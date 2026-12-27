"""Seerr requests joined with what their requester watched.

Seerr forgets a deleted request completely, so every request ever seen is kept in
/data/wishes.json. One that is missing from a later complete list was deleted, which here means
the title could not be found.
"""
from __future__ import annotations

import logging
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from atomic_io import atomic_write_json, read_json
from stats.clients import Seerr, ServiceError

logger = logging.getLogger(__name__)

_TTL = 120
_WAIT = 10  # seconds to wait for a first load that is already running
_RETRY_AFTER = 30
_DAY = 86400
_DETAILS_MAX_AGE = 7 * _DAY  # running series gain episodes
_POSTER = "https://image.tmdb.org/t/p/w342"
_DECLINED, _COMPLETED = 3, 5  # Seerr MediaRequestStatus
_PARTIAL, _AVAILABLE, _DELETED = 4, 5, 7  # Seerr MediaStatus


def _epoch(text: Optional[str]) -> Optional[float]:
    if not text:
        return None
    try:
        parsed = datetime.fromisoformat(text.replace("Z", "+00:00"))
    except ValueError:
        return None
    return (parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)).timestamp()


def _available_at(request: Dict[str, Any], media: Dict[str, Any]) -> Optional[float]:
    """When the wish arrived. ``mediaAddedAt`` defaults to the creation time in Seerr, and it is
    older than the wish for further seasons; then the completion of the request counts."""
    created, added = _epoch(request.get("createdAt")), _epoch(media.get("mediaAddedAt"))
    if created and added and added > created + 60:
        return added
    return _epoch(request.get("updatedAt")) if request.get("status") == _COMPLETED else None


def _arrived(request: Dict[str, Any], media: Dict[str, Any], status: Any, seasons: List[Dict[str, Any]]) -> bool:
    """Is what was asked for in the library? The state of a whole series says nothing about one
    season: it is "partial" as soon as any other season is there."""
    if status == _AVAILABLE or (status == _PARTIAL and not seasons):
        return True
    if status != _PARTIAL:
        return False
    suffix = "4k" if request.get("is4k") else ""
    wanted = {s["seasonNumber"] for s in seasons}
    return (request.get("status") == _COMPLETED
            or any(s.get("status") == _COMPLETED for s in seasons)
            or any(s.get("seasonNumber") in wanted and s.get(f"status{suffix}") in (_PARTIAL, _AVAILABLE)
                   for s in media.get("seasons") or []))


def _superseded(old: Dict[str, Any], new: Dict[str, Any]) -> bool:
    """A later wish for the same thing: the earlier one was fulfilled and its file deleted since."""
    if old is new or new["created"] <= old["created"] or old.get("variant") != new.get("variant"):
        return False
    return old["type"] == "movie" or not new["seasons"] or bool(set(old["seasons"]) & set(new["seasons"]))


def _record(request: Dict[str, Any], plex_ids: Dict[int, str]) -> Optional[Dict[str, Any]]:
    media = request.get("media") or {}
    requester = (request.get("requestedBy") or {}).get("id")
    if not media.get("tmdbId") or requester not in plex_ids:
        return None
    suffix = "4k" if request.get("is4k") else ""
    keys = [media.get(f"ratingKey{suffix}"), media.get("ratingKey"), *(media.get("plexRatingKeys") or [])]
    status = media.get(f"status{suffix}")
    seasons = [s for s in request.get("seasons") or [] if s.get("seasonNumber") is not None]
    arrived = _arrived(request, media, status, seasons)
    return {
        "user": plex_ids[requester],
        "type": "show" if request.get("type") == "tv" else "movie",
        "tmdb": media["tmdbId"],
        "created": _epoch(request.get("createdAt")) or time.time(),
        "available": arrived,
        "available_at": _available_at(request, media) if arrived else None,
        "gone": status == _DELETED or request.get("status") == _DECLINED,
        "keys": list(dict.fromkeys(str(k) for k in keys if k)),
        "seasons": sorted(s["seasonNumber"] for s in seasons),
        "variant": suffix,
    }


def _details(data: Dict[str, Any]) -> Dict[str, Any]:
    last = data.get("lastEpisodeToAir") or {}
    seasons = {}
    for season in data.get("seasons") or []:
        number, count = season.get("seasonNumber"), season.get("episodeCount") or 0
        # Episodes that have not aired yet cannot be watched.
        if last.get("seasonNumber") is not None and number:
            if number > last["seasonNumber"]:
                count = 0
            elif number == last["seasonNumber"]:
                count = min(count, last.get("episodeNumber") or count)
        seasons[str(number)] = count
    released = data.get("releaseDate") or data.get("firstAirDate") or ""
    return {
        "title": data.get("title") or data.get("name") or "",
        "original": data.get("originalTitle") or data.get("originalName") or "",
        "year": int(released[:4]) if released[:4].isdigit() else None,
        "poster": f"{_POSTER}{data['posterPath']}" if data.get("posterPath") else "",
        "seasons": seasons,
        "fetched": time.time(),
    }


def _load_titles(client: Seerr, requests: Dict[str, Dict[str, Any]], known: Dict[str, Dict[str, Any]],
                 now: float) -> Dict[str, Dict[str, Any]]:
    """Details of titles that are new, and of series old enough to have gained episodes."""
    found: Dict[str, Dict[str, Any]] = {}

    def due(record: Dict[str, Any]) -> bool:
        title = known.get(f"{record['type']}-{record['tmdb']}")
        return not title or (record["type"] == "show" and now - title["fetched"] > _DETAILS_MAX_AGE)

    def load(item: Tuple[str, int]) -> None:
        kind, tmdb = item
        try:
            found[f"{kind}-{tmdb}"] = _details(client.details("tv" if kind == "show" else "movie", tmdb))
        except ServiceError as exc:
            logger.warning("No details for %s %s: %s", kind, tmdb, exc)

    missing = {(r["type"], r["tmdb"]) for r in requests.values() if due(r)}
    if missing:
        with ThreadPoolExecutor(max_workers=6) as pool:
            list(pool.map(load, missing))
    return found


class Wishes:
    def __init__(self, path: str) -> None:
        self._path = path
        self._lock = threading.Lock()  # guards the two dicts below, held only briefly
        self._syncing = threading.Lock()
        self._synced = 0.0
        self._failed: Optional[tuple] = None  # (when, error) of the last failed sync
        stored = read_json(path, {}) or {}
        self._requests: Dict[str, Dict[str, Any]] = stored.get("requests", {})
        self._titles: Dict[str, Dict[str, Any]] = stored.get("titles", {})

    def sync(self, config: Dict[str, Any], force: bool = False) -> None:
        """Take over the current Seerr state; requests that vanished are marked as removed."""
        client = Seerr(config)
        # One sync at a time. Whoever comes meanwhile gets the previous list instead of waiting;
        # only the very first load has nothing to show yet.
        if not self._syncing.acquire(timeout=-1 if force else 0 if self._requests else _WAIT):
            if self._requests:
                return
            raise ServiceError("Seerr wird gerade zum ersten Mal eingelesen – gleich nochmal versuchen")
        try:
            if not force and self._synced and time.monotonic() - self._synced < _TTL:
                return
            if not force and self._failed and time.monotonic() - self._failed[0] < _RETRY_AFTER:
                raise self._failed[1]
            try:
                self._sync(client)
            except ServiceError as exc:
                self._failed = (time.monotonic(), exc)
                raise
            self._synced, self._failed = time.monotonic(), None
        finally:
            self._syncing.release()

    def _sync(self, client: Seerr) -> None:
        plex_ids = {u["id"]: str(u["plexId"]) for u in client.users() if u.get("plexId")}
        listed = client.requests()
        now = time.time()
        requests = {ident: dict(record) for ident, record in self._requests.items()}
        for request in listed:
            record = _record(request, plex_ids)
            if record:
                requests[str(request["id"])] = record  # replaces an earlier removed mark
        # An empty Seerr after a reset must not turn every wish into a deleted one.
        if listed:
            present = {str(r["id"]) for r in listed}
            for ident, record in requests.items():
                if ident not in present:
                    record.setdefault("removed_at", now)
        titles = {**self._titles, **_load_titles(client, requests, self._titles, now)}
        with self._lock:
            self._requests, self._titles = requests, titles
        atomic_write_json(self._path, {"requests": requests, "titles": titles}, ensure_ascii=False)

    def known(self) -> bool:
        return bool(self._requests)

    def keys(self) -> List[str]:
        """Plex keys of every wished title that is in the library."""
        with self._lock:
            return [k for r in self._requests.values() if r["available"] for k in r["keys"]]

    def items(self, plays: List[Dict[str, Any]], user: Optional[str], machine_id: Optional[str],
              plex_titles: Dict[str, Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Wishes of ``user`` (None = everyone), each with its state and link target.
        ``plex_titles`` holds what Plex calls a title, see ``PlexHistory.titles``."""
        with self._lock:
            records = [(i, dict(r)) for i, r in self._requests.items() if user in (None, r["user"])]
            titles = dict(self._titles)
        seen = _Seen(plays, plex_titles)
        out = []
        for ident, record in _merged(records):
            title = titles.get(f"{record['type']}-{record['tmdb']}")
            if title and title["title"]:
                out.append(_item(ident, record, title, seen, machine_id))
        order = {"progress": 0, "ready": 1, "waiting": 2, "watched": 3, "removed": 4}
        out.sort(key=lambda i: (order[i["status"]], -i["requested_at"]))
        return out


def _merged(records: List[Tuple[str, Dict[str, Any]]]) -> List[Tuple[str, Dict[str, Any]]]:
    """One wish per person and title: seasons asked for separately belong together, and a wish
    that was deleted and made again counts as the new one."""
    groups: Dict[Tuple[str, str, int], List[Tuple[str, Dict[str, Any]]]] = {}
    for ident, record in records:
        groups.setdefault((record["user"], record["type"], record["tmdb"]), []).append((ident, record))
    out = []
    for group in groups.values():
        alive = [g for g in group if not g[1].get("removed_at") and not g[1]["gone"]] or group
        alive = [g for g in alive if not any(_superseded(g[1], other[1]) for other in alive)]
        alive.sort(key=lambda g: g[1]["created"])
        ident, merged = alive[0]
        for _, other in alive[1:]:
            merged["available"] = merged["available"] or other["available"]
            merged["available_at"] = merged["available_at"] or other["available_at"]
            merged["keys"] = list(dict.fromkeys(merged["keys"] + other["keys"]))
            # No season list means the whole series.
            both = merged["seasons"] and other["seasons"]
            merged["seasons"] = sorted({*merged["seasons"], *other["seasons"]}) if both else []
        out.append((ident, merged))
    return out


class _Seen:
    """Lookup of plays per user, by Plex key and, because keys change on re-adding, by Plex's
    global id and by title. Plex and Seerr may name the same film differently, so both count."""

    def __init__(self, plays: List[Dict[str, Any]], plex_titles: Dict[str, Dict[str, Any]]) -> None:
        self._plex_titles = plex_titles
        self._index: Dict[Tuple[str, str, str], List[Dict[str, Any]]] = {}
        for play in plays:
            refs = [play["show_key"] or play["key"], f"title:{play['title'].casefold()}"]
            if play["guid"].startswith("plex://"):  # others, like local://, are not unique
                refs.append(play["guid"])
            for ref in refs:
                self._index.setdefault((play["user"], play["type"], ref), []).append(play)

    def of(self, record: Dict[str, Any], title: Dict[str, Any]) -> List[Dict[str, Any]]:
        def find(ref: str) -> List[Dict[str, Any]]:
            return self._index.get((record["user"], record["type"], ref), [])

        known = [self._plex_titles[key] for key in record["keys"] if key in self._plex_titles]
        found = [p for ref in (*record["keys"], *(k["guid"] for k in known if k["guid"])) for p in find(ref)]
        names = (title["title"], title["original"], *(n for k in known for n in k["names"]))
        for name in {n.casefold() for n in names} - {""}:
            for play in find(f"title:{name}"):
                # Same-named films differ by year; an episode's year says nothing about its series.
                same_year = not play["year"] or not title["year"] or abs(play["year"] - title["year"]) <= 1
                if record["type"] == "show" or same_year:
                    found.append(play)
        return found


def _item(ident: str, record: Dict[str, Any], title: Dict[str, Any], seen: _Seen,
          machine_id: Optional[str]) -> Dict[str, Any]:
    plays = seen.of(record, title)
    episodes_seen = episodes_total = None
    if record["type"] == "movie":
        done = any(p["watched"] for p in plays)
        progress = max((p["percent"] for p in plays), default=0) / 100
    else:
        wanted = record["seasons"] or [int(s) for s in title["seasons"] if s.isdigit() and s != "0"]
        episodes_total = sum(title["seasons"].get(str(s), 0) for s in wanted)
        episodes_seen = len({(p["season"], p["episode"]) for p in plays if p["watched"] and p["season"] in wanted})
        done = 0 < episodes_total <= episodes_seen
        progress = episodes_seen / episodes_total if episodes_total else 0

    if done:
        status = "watched"
    elif record.get("removed_at") or record["gone"]:
        status = "removed"
    elif not record["available"]:
        status = "waiting"
    else:
        status = "progress" if progress >= 0.02 else "ready"

    arrived = record["available_at"]
    key = record["keys"][0] if record["available"] and record["keys"] and status != "removed" else None
    # Plex shows the owner's own artwork (cover files in the film folder); TMDB, where Seerr gets
    # its covers, fills in for everything that is not in the library.
    posters = [f"/api/stats/thumb/{key}"] if key else []
    if title["poster"]:
        posters.append(title["poster"])
    return {
        "id": ident, "user_id": record["user"], "title": title["title"], "year": title["year"],
        "type": record["type"], "posters": posters, "status": status,
        "requested_at": record["created"],
        "wait_days": (arrived - record["created"]) / _DAY if arrived else None,
        "waiting_days": (time.time() - record["created"]) / _DAY if status == "waiting" else None,
        "progress": progress if status == "progress" else None,
        "episodes_seen": episodes_seen, "episodes_total": episodes_total,
        "machine_id": machine_id,
        "rating_key": key,
    }
