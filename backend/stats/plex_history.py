"""Plex's own watch history, merged into the one from Tautulli.

Tautulli only has what it saw being played, and it judges "watched" by its own threshold. Plex
keeps a line per watched title and account. It is an extra source: while it does not answer, the
statistics show what Tautulli knows. Everything is loaded in a background thread, so a slow Plex
never holds up a page for long.
"""
from __future__ import annotations

import logging
import threading
import time
from bisect import bisect_left
from collections import defaultdict
from typing import Any, Dict, Iterable, List, Optional, Tuple

import requests

from plex_client import api_base

logger = logging.getLogger(__name__)

_TTL = 300
_RETRY_AFTER = 60
_FIRST_WAIT = 8  # seconds a page waits for the very first load
_TIMEOUT = 15
_PAGE = 5000
_KEYS_PER_CALL = 100
_OVERLAP = 2 * 86400
_OWNER_ACCOUNT = "1"  # Plex lists the server owner under this number instead of the account id
_UNUSED = "Media,Genre,Country,Role,Director,Writer,Producer,Collection,Guid,Rating,Image,Similar,Chapter,Marker"

_SAME_PLAY = (-3600, 86400)  # Plex marks a title this long after Tautulli's start of the play
_BULK_GAP = 120  # titles marked within this many seconds were ticked off, not watched
_LONGEST = 6 * 3600
_TOLERANCE = 300


def _key(path: Optional[str]) -> str:
    return (path or "").rsplit("/", 1)[-1]


def _play(row: Dict[str, Any], owner_id: Optional[str]) -> Dict[str, Any]:
    """The shape of a Tautulli play; ``at`` is the moment Plex counted the title as watched."""
    show = row["type"] == "episode"
    account = str(row.get("accountID"))
    released = str(row.get("originallyAvailableAt") or "")[:4]
    return {
        "user": owner_id if account == _OWNER_ACCOUNT and owner_id else account,
        "type": "show" if show else "movie",
        "key": str(row.get("ratingKey") or ""),
        "show_key": _key(row.get("grandparentKey")) if show else "",
        "guid": "",
        "title": (row.get("grandparentTitle") if show else row.get("title")) or "",
        "season": row.get("parentIndex") if show else None,
        "episode": row.get("index") if show else None,
        "year": int(released) if released.isdigit() else None,
        "at": int(row.get("viewedAt") or 0),
        "seconds": 0,
        "percent": 100,
        "watched": True,
    }


def _refs(play: Dict[str, Any]) -> List[tuple]:
    refs = [(play["user"], play["type"], play["title"].casefold(), play["season"], play["episode"])]
    if play["key"]:
        refs.append((play["user"], play["key"]))
    return refs


def _match(tautulli: List[Dict[str, Any]],
           plex: List[Dict[str, Any]]) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """(Tautulli's plays, with "watched" added where Plex says so; plays only Plex knows)."""
    index: Dict[tuple, List[int]] = defaultdict(list)
    for pos, play in enumerate(tautulli):
        for ref in _refs(play):
            index[ref].append(pos)
    out, missing = list(tautulli), []
    for play in plex:
        same = {pos for ref in _refs(play) for pos in index.get(ref, ())
                if _SAME_PLAY[0] <= play["at"] - tautulli[pos]["at"] <= _SAME_PLAY[1]}
        if not same:
            missing.append(play)
        elif not any(out[pos]["watched"] for pos in same):
            last = max(same)
            out[last] = {**out[last], "watched": True}
    return out, missing


def _with_time(tautulli: List[Dict[str, Any]], missing: List[Dict[str, Any]],
               titles: Dict[str, Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Plex stores no watched time, so a title counts with its runtime. Not when it was ticked off
    together with others or when the person was watching something else: then it is only "seen"."""
    busy: Dict[str, List[Tuple[int, int]]] = defaultdict(list)
    for play in tautulli:
        busy[play["user"]].append((play["at"], play["at"] + play["seconds"]))
    own: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    for play in sorted(missing, key=lambda p: p["at"]):
        own[play["user"]].append(play)
    out = []
    for user, plays in own.items():
        spans = sorted(busy[user])
        free_from = 0
        for pos, play in enumerate(plays):
            end = play["at"]
            begin = end - titles.get(play["key"], {}).get("seconds", 0)
            near = plays[max(0, pos - 1):pos] + plays[pos + 1:pos + 2]
            ticked = any(abs(n["at"] - end) < _BULK_GAP for n in near)
            around = spans[bisect_left(spans, (begin - _LONGEST, 0)):bisect_left(spans, (end, 0))]
            overlap = any(stop > begin + _TOLERANCE and start < end - _TOLERANCE for start, stop in around)
            if ticked or overlap or begin < free_from - _TOLERANCE:
                out.append(play)
                continue
            free_from = end
            out.append({**play, "at": begin, "seconds": end - begin})
    return out


class PlexHistory:
    def __init__(self) -> None:
        self._lock = threading.Lock()  # guards the start of a worker
        self._worker: Optional[threading.Thread] = None
        self._source: Optional[tuple] = None
        self._rows: Dict[str, Dict[str, Any]] = {}
        self._titles: Dict[str, Dict[str, Any]] = {}
        self._loaded = 0.0
        self._failed = 0.0

    def merged(self, tautulli: List[Dict[str, Any]], plex: Dict[str, Any], owner_id: Optional[str],
               keys: Iterable[str]) -> List[Dict[str, Any]]:
        """All plays from both sources, oldest first. ``keys`` are titles whose names are needed."""
        self._refresh(tautulli, plex, owner_id, set(keys))
        rows = self._rows
        if not rows:
            return tautulli
        known, missing = _match(tautulli, [_play(r, owner_id) for r in rows.values()])
        return sorted(known + _with_time(tautulli, missing, self._titles), key=lambda p: p["at"])

    def titles(self) -> Dict[str, Dict[str, Any]]:
        """Plex's own names, id and runtime by rating key: {"guid", "names", "seconds"}."""
        return self._titles

    def _refresh(self, tautulli: List[Dict[str, Any]], plex: Dict[str, Any], owner_id: Optional[str],
                 keys: set) -> None:
        source = (api_base(plex), plex.get("token"))
        if not all(source):
            return
        with self._lock:
            running = self._worker and self._worker.is_alive()
            if source != self._source and not running:
                self._source, self._rows, self._titles = source, {}, {}
                self._loaded = self._failed = 0.0
            now = time.monotonic()
            due = not self._loaded or now - self._loaded > _TTL or keys - self._titles.keys()
            if not running and due and not (self._failed and now - self._failed < _RETRY_AFTER):
                self._worker = threading.Thread(target=self._load, args=(tautulli, owner_id, keys),
                                                name="plex-history", daemon=True)
                self._worker.start()
            worker = self._worker
        if worker and not self._loaded and not self._failed:
            worker.join(_FIRST_WAIT)

    def _load(self, tautulli: List[Dict[str, Any]], owner_id: Optional[str], keys: set) -> None:
        try:
            self._fetch_titles(keys)
            if not self._loaded or time.monotonic() - self._loaded > _TTL:
                self._fetch_history()
            missing = _match(tautulli, [_play(r, owner_id) for r in self._rows.values()])[1]
            self._fetch_titles({p["key"] for p in missing if p["key"]})
            self._loaded, self._failed = time.monotonic(), 0.0
        except Exception as exc:  # noqa: BLE001 — an extra source; only the type, the text may hold the address
            self._failed = time.monotonic()
            logger.warning("Plex watch history skipped: %s", type(exc).__name__)

    def _get(self, path: str, **params: Any) -> Dict[str, Any]:
        base, token = self._source
        resp = requests.get(f"{base}{path}", params=params, timeout=_TIMEOUT, verify=False,
                            headers={"X-Plex-Token": token, "Accept": "application/json"})
        if resp.status_code == 404:  # none of the asked titles exists any more
            return {}
        resp.raise_for_status()
        return resp.json().get("MediaContainer") or {}

    def _fetch_history(self) -> None:
        filters = {}
        if self._rows:
            filters["viewedAt>"] = max(int(r.get("viewedAt") or 0) for r in self._rows.values()) - _OVERLAP
        fresh: Dict[str, Dict[str, Any]] = {}
        start = 0
        while True:
            page = self._get("/status/sessions/history/all", sort="viewedAt:desc", **filters,
                             **{"X-Plex-Container-Start": start, "X-Plex-Container-Size": _PAGE})
            rows = page.get("Metadata") or []
            fresh.update({r["historyKey"]: r for r in rows
                          if r.get("historyKey") and r.get("type") in ("movie", "episode")})
            start += len(rows)
            if not rows or start >= int(page.get("totalSize") or 0):
                break
        self._rows = {**self._rows, **fresh}

    def _fetch_titles(self, keys: Iterable[str]) -> None:
        wanted = sorted(set(keys) - self._titles.keys())
        for first in range(0, len(wanted), _KEYS_PER_CALL):
            chunk = wanted[first:first + _KEYS_PER_CALL]
            found = self._get(f"/library/metadata/{','.join(chunk)}", excludeElements=_UNUSED).get("Metadata") or []
            titles = {str(i.get("ratingKey")): {
                "guid": i.get("guid") or "",
                "names": [n for n in (i.get("title"), i.get("originalTitle")) if n],
                "seconds": int(i.get("duration") or 0) // 1000,
            } for i in found}
            # Vanished titles are remembered too, else every request would ask for them again.
            empty = {"guid": "", "names": [], "seconds": 0}
            self._titles = {**self._titles, **{k: titles.get(k, empty) for k in chunk}}
