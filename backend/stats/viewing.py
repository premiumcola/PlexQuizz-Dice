"""Turns plays into the numbers behind the "Geschaut" view."""
from __future__ import annotations

import os
from collections import defaultdict
from datetime import datetime, timedelta
from typing import Any, Dict, Iterator, List, Optional, Tuple
from zoneinfo import ZoneInfo

ZONE = ZoneInfo(os.environ.get("TZ") or "Europe/Berlin")
_TOP = 8
_RECENT = 12
# Hours that make up each viewer type; the one with the most time wins.
_TYPES = {
    "morning": range(5, 11),
    "day": range(11, 17),
    "evening": range(17, 22),
    "night": (22, 23, 0, 1, 2, 3, 4),
}


def _slices(play: Dict[str, Any]) -> Iterator[Tuple[datetime, float]]:
    """Spread a play over the clock hours it ran in: (local time, minutes)."""
    at, left = play["at"], play["seconds"]
    while left > 0:
        step = min(left, 3600 - at % 3600)
        yield datetime.fromtimestamp(at, ZONE), step / 60
        at += step
        left -= step


def _range_start(days: int, now: datetime) -> datetime:
    midnight = now.replace(hour=0, minute=0, second=0, microsecond=0)
    if days < 365:
        return midnight - timedelta(days=days - 1)
    months = now.year * 12 + now.month - 1 - 11
    return midnight.replace(year=months // 12, month=months % 12 + 1, day=1)


def _bar_dates(start: datetime, now: datetime, monthly: bool) -> List[str]:
    out = []
    day = start.date()
    while day <= now.date():
        out.append(day.isoformat())
        day = (day.replace(day=1) + timedelta(days=32)).replace(day=1) if monthly else day + timedelta(days=1)
    return out


def _longest_streak(days: List[str]) -> int:
    best = run = 0
    previous = None
    for text in sorted(days):
        day = datetime.fromisoformat(text).date()
        run = run + 1 if previous and day - previous == timedelta(days=1) else 1
        best = max(best, run)
        previous = day
    return best


def _title_key(play: Dict[str, Any]) -> Tuple[str, str]:
    return play["type"], play["show_key"] or play["key"] or play["title"]


def _posters(play: Dict[str, Any]) -> List[str]:
    key = play["show_key"] or play["key"]
    return [f"/api/stats/thumb/{key}"] if key else []


def summarize(plays: List[Dict[str, Any]], days: int, machine_id: Optional[str],
              users: Optional[List[Dict[str, Any]]] = None,
              now: Optional[datetime] = None) -> Dict[str, Any]:
    """Statistics for the last ``days`` days; with ``users`` also the time per user."""
    now = now or datetime.now(ZONE)
    monthly = days >= 365
    start = _range_start(days, now)
    first = start.timestamp()
    before = first - (now.timestamp() - first)
    current = [p for p in plays if p["at"] >= first]

    bars = {d: {"date": d, "movie": 0.0, "show": 0.0} for d in _bar_dates(start, now, monthly)}
    hours = [0.0] * 24
    weekdays = [0.0] * 7
    active = set()
    by_title: Dict[Tuple[str, str], Dict[str, Any]] = {}
    by_user: Dict[str, float] = defaultdict(float)
    for play in current:
        for at, minutes in _slices(play):
            day = at.date()
            bar = bars.get((day.replace(day=1) if monthly else day).isoformat())
            if bar:
                bar[play["type"]] += minutes
            hours[at.hour] += minutes
            weekdays[at.weekday()] += minutes
            active.add(day.isoformat())
        minutes = play["seconds"] / 60
        by_user[play["user"]] += minutes
        entry = by_title.setdefault(_title_key(play), {
            "title": play["title"], "type": play["type"], "posters": [], "minutes": 0.0})
        entry["minutes"] += minutes
        entry["posters"] = _posters(play)  # newest wins: Plex keys change when an item is re-added

    finished = {(p["type"], p["key"] or (p["title"], p["season"], p["episode"])) for p in current if p["watched"]}
    types = {name: sum(hours[h] for h in span) for name, span in _TYPES.items()}
    result = {
        "totals": {
            "minutes": sum(p["seconds"] for p in current) / 60,
            "previous_minutes": sum(p["seconds"] for p in plays if before <= p["at"] < first) / 60,
            "movies": sum(1 for kind, _ in finished if kind == "movie"),
            "episodes": sum(1 for kind, _ in finished if kind == "show"),
            "active_days": len(active),
            "streak": _longest_streak(list(active)),
        },
        "bucket": "month" if monthly else "day",
        "bars": list(bars.values()),
        "hours": hours,
        "weekdays": weekdays,
        "viewer_type": max(types, key=types.get),
        "top": sorted(by_title.values(), key=lambda t: -t["minutes"])[:_TOP],
        "recent": _recent(current, machine_id),
    }
    if users is not None:
        ranked = [{**u, "minutes": by_user.get(u["id"], 0.0)} for u in users]
        result["users"] = sorted((u for u in ranked if u["minutes"] >= 1), key=lambda u: -u["minutes"])
    return result


def _recent(plays: List[Dict[str, Any]], machine_id: Optional[str]) -> List[Dict[str, Any]]:
    """Newest titles once each, with how far they were watched."""
    out: Dict[str, Dict[str, Any]] = {}
    for play in reversed(plays):
        ident = play["key"] or f"{play['title']}-{play['season']}-{play['episode']}"
        percent = 100 if play["watched"] else min(100, play["percent"])
        if ident in out:
            out[ident]["percent"] = max(out[ident]["percent"], percent)
        elif len(out) < _RECENT:
            episode = None
            if play["season"] is not None and play["episode"] is not None and play["type"] == "show":
                episode = f"S{play['season']} · E{play['episode']}"
            out[ident] = {
                "id": ident, "title": play["title"], "type": play["type"], "posters": _posters(play),
                "episode": episode, "percent": percent, "at": play["at"],
                "machine_id": machine_id, "rating_key": play["key"],
                "plex_type": 4 if play["type"] == "show" else 1,
            }
    return list(out.values())
