"""Tautulli play history, held in memory and topped up with what is new."""
from __future__ import annotations

import threading
import time
from datetime import date, timedelta
from typing import Any, Dict, List, Optional

from stats.clients import ServiceError, Tautulli

_TTL = 120
_PAGE = 5000
_WAIT = 10  # seconds to wait for a first load that is already running
_RETRY_AFTER = 30  # a hanging Tautulli must not cost every request its own timeout
_FULL_RELOAD = 6 * 3600  # notices plays that were deleted in Tautulli


def _slim(row: Dict[str, Any]) -> Dict[str, Any]:
    show = row.get("media_type") == "episode"
    return {
        "user": str(row.get("user_id")),
        "type": "show" if show else "movie",
        "key": str(row.get("rating_key") or ""),
        "show_key": str(row.get("grandparent_rating_key") or "") if show else "",
        "guid": "" if show else str(row.get("guid") or ""),
        "title": (row.get("grandparent_title") if show else row.get("title")) or row.get("full_title") or "",
        "season": _int(row.get("parent_media_index")),
        "episode": _int(row.get("media_index")),
        "year": _int(row.get("year")),
        "at": int(row.get("started") or row.get("date") or 0),
        "seconds": int(row.get("play_duration") or row.get("duration") or 0),
        "percent": _int(row.get("percent_complete")) or 0,
        "watched": row.get("watched_status") == 1,
    }


def _int(value: Any) -> Optional[int]:
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


class History:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._source: Optional[tuple] = None
        self._rows: Dict[int, Dict[str, Any]] = {}
        self._loaded = 0.0
        self._full = 0.0
        self._failed: Optional[tuple] = None  # (when, error) of the last failed fetch

    def rows(self, config: Dict[str, Any]) -> List[Dict[str, Any]]:
        """All film and episode plays of all users, oldest first."""
        client = Tautulli(config)
        source = (config.get("url"), config.get("api_key"))
        if not self._lock.acquire(timeout=_WAIT if source != self._source or not self._full else 0):
            # Someone else is fetching: known plays do for now, and no thread piles up behind it.
            if source == self._source and self._full:
                return self._sorted()
            raise ServiceError("Tautulli wird gerade eingelesen – gleich nochmal versuchen")
        try:
            if source != self._source:
                self._rows, self._loaded, self._full, self._failed, self._source = {}, 0.0, 0.0, None, source
            now = time.monotonic()
            if self._failed and now - self._failed[0] < _RETRY_AFTER:
                if self._full:
                    return self._sorted()
                raise self._failed[1]
            if not self._loaded or now - self._loaded > _TTL:
                try:
                    self._fetch(client)
                except ServiceError as exc:
                    self._failed = (time.monotonic(), exc)
                    if not self._full:
                        raise
                else:
                    self._loaded, self._failed = time.monotonic(), None
            return self._sorted()
        finally:
            self._lock.release()

    def _sorted(self) -> List[Dict[str, Any]]:
        return sorted(self._rows.values(), key=lambda r: r["at"])

    def _fetch(self, client: Tautulli) -> None:
        filters = {}
        kept: Dict[int, Dict[str, Any]] = {}
        full = not self._rows or time.monotonic() - self._full > _FULL_RELOAD
        if not full:
            # Two days of overlap catch plays that were still running at the last fetch.
            newest = date.fromtimestamp(max(r["at"] for r in self._rows.values()))
            filters["after"] = (newest - timedelta(days=2)).isoformat()
            # A day less than what is asked for, so no time zone difference can lose a play.
            border = time.mktime((newest - timedelta(days=1)).timetuple())
            kept = {i: r for i, r in self._rows.items() if r["at"] < border}
        fresh: Dict[int, Dict[str, Any]] = {}
        start = 0
        while True:
            page, total = client.history(start, _PAGE, **filters)
            for row in page:
                # Live TV always counts as fully watched in Tautulli, even after ten seconds.
                if row.get("media_type") in ("movie", "episode") and row.get("row_id") and not row.get("live"):
                    fresh[row["row_id"]] = _slim(row)
            start += _PAGE
            if not page or start >= total:
                break
        # Only a complete load counts; a failure halfway leaves the previous state in place.
        self._rows = {**kept, **fresh}
        if full:
            self._full = time.monotonic()
