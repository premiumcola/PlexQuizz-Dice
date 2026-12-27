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
_BAR_TITLES = 12
_MIN_OTHERS = 3  # with fewer people an average would give away a single person
_KINDS = ("movie", "show")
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
    """Identity by name: the Plex key changes when a title is replaced."""
    year = f" {play['year']}" if play["type"] == "movie" else ""
    return play["type"], f"{play['title'].casefold()}{year}"


def _posters(play: Dict[str, Any]) -> List[str]:
    key = play["show_key"] or play["key"]
    return [f"/api/stats/thumb/{key}"] if key else []


def minutes_by_user(plays: List[Dict[str, Any]], days: int, now: Optional[datetime] = None) -> Dict[str, float]:
    """Watched minutes per user id in the last ``days`` days."""
    first = _range_start(days, now or datetime.now(ZONE)).timestamp()
    out: Dict[str, float] = defaultdict(float)
    for play in plays:
        if play["at"] >= first:
            out[play["user"]] += play["seconds"] / 60
    return out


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
    bar_titles: Dict[str, Dict[Tuple[str, str], Dict[str, Any]]] = {d: {} for d in bars}
    hours = {kind: [0.0] * 24 for kind in _KINDS}
    weekdays = {kind: [0.0] * 7 for kind in _KINDS}
    active = set()
    by_title: Dict[Tuple[str, str], Dict[str, Any]] = {}
    for play in current:
        for at, minutes in _slices(play):
            day = at.date()
            bar = (day.replace(day=1) if monthly else day).isoformat()
            if bar in bars:
                bars[bar][play["type"]] += minutes
                _add_title(bar_titles[bar], play, minutes, machine_id)
            hours[play["type"]][at.hour] += minutes
            weekdays[play["type"]][at.weekday()] += minutes
            active.add(day.isoformat())
        _add_title(by_title, play, play["seconds"] / 60, machine_id)

    finished = {(*_title_key(p), p["season"], p["episode"]) for p in current if p["watched"]}
    for date, titles in bar_titles.items():
        bars[date]["items"] = _ranked(titles, _BAR_TITLES)
    result = {
        "totals": {
            "minutes": sum(p["seconds"] for p in current) / 60,
            "previous_minutes": sum(p["seconds"] for p in plays if before <= p["at"] < first) / 60,
            "movies": sum(1 for kind, *_ in finished if kind == "movie"),
            "episodes": sum(1 for kind, *_ in finished if kind == "show"),
            "active_days": len(active),
            "streak": _longest_streak(list(active)),
        },
        "bucket": "month" if monthly else "day",
        "bars": list(bars.values()),
        "hours": hours,
        "weekdays": weekdays,
        "viewer_type": _viewer_type([m + s for m, s in zip(hours["movie"], hours["show"])]),
        "top": _ranked(by_title, _TOP),
        "recent": _recent(current, machine_id),
    }
    if users is not None:
        by_user = minutes_by_user(current, days, now)
        ranked = [{**u, "minutes": by_user.get(u["id"], 0.0)} for u in users]
        result["users"] = sorted((u for u in ranked if u["minutes"] >= 1), key=lambda u: -u["minutes"])
    return result


def _add_title(titles: Dict[Tuple[str, str], Dict[str, Any]], play: Dict[str, Any],
               minutes: float, machine_id: Optional[str]) -> None:
    entry = titles.setdefault(_title_key(play), {"title": play["title"], "type": play["type"], "minutes": 0.0})
    entry["minutes"] += minutes
    # Newest wins: Plex keys change when an item is re-added.
    entry.update(posters=_posters(play), machine_id=machine_id, rating_key=play["show_key"] or play["key"])


def _ranked(titles: Dict[Tuple[str, str], Dict[str, Any]], limit: int) -> List[Dict[str, Any]]:
    timed = (t for t in titles.values() if t["minutes"] > 0)
    return sorted(timed, key=lambda t: -t["minutes"])[:limit]


def _viewer_type(hours: List[float]) -> str:
    return max(_TYPES, key=lambda name: sum(hours[h] for h in _TYPES[name]))


def _habits(plays: List[Dict[str, Any]]) -> Dict[str, Any]:
    """One person's habits as shares of their own time, so heavy and light viewers compare."""
    hours = [0.0] * 24
    weekend = 0.0
    for play in plays:
        for at, minutes in _slices(play):
            hours[at.hour] += minutes
            weekend += minutes if at.weekday() >= 5 else 0
    total = sum(hours)
    return {
        "minutes": total,
        "movies": sum(p["seconds"] for p in plays if p["type"] == "movie") / 60 / total,
        "night": sum(hours[h] for h in _TYPES["night"]) / total,
        "weekend": weekend / total,
        "hours": [h / total for h in hours],
        "type": _viewer_type(hours),
    }


def compare(plays: List[Dict[str, Any]], user: str, days: int,
            now: Optional[datetime] = None) -> Optional[Dict[str, Any]]:
    """``user`` next to the average of everybody else, without naming or counting anyone's
    data singly. None while too few others watched something."""
    first = _range_start(days, now or datetime.now(ZONE)).timestamp()
    grouped: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    for play in plays:
        if play["at"] >= first and play["seconds"] > 0:
            grouped[play["user"]].append(play)
    mine = grouped.pop(user, None)
    if not mine or len(grouped) < _MIN_OTHERS:
        return None
    others = [_habits(p) for p in grouped.values()]

    def mean(key: str) -> float:
        return sum(o[key] for o in others) / len(others)

    me = _habits(mine)
    return {
        "metrics": [{"id": key, "me": me[key], "others": mean(key)}
                    for key in ("minutes", "movies", "night", "weekend")],
        "hours": [sum(o["hours"][h] for o in others) / len(others) for h in range(24)],
        "types": {name: sum(1 for o in others if o["type"] == name) / len(others) for name in _TYPES},
    }


def _recent(plays: List[Dict[str, Any]], machine_id: Optional[str]) -> List[Dict[str, Any]]:
    """Newest titles once each, with how far they were watched."""
    out: Dict[str, Dict[str, Any]] = {}
    for play in reversed(plays):
        ident = "-".join(str(part) for part in (*_title_key(play), play["season"], play["episode"]))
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
                "show_key": play["show_key"],
            }
    return list(out.values())
