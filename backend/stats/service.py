"""Wires Tautulli and Seerr to the stats routes and keeps the wish list current."""
from __future__ import annotations

import logging
import os
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Dict, List, Optional
from urllib.parse import urlsplit

from access import machine_id
from services import DATA_DIR, settings_store
from plex_client import _lan_link_base
from stats.clients import Seerr, ServiceError, Tautulli, find
from stats.history import History
from stats.plex_history import PlexHistory
from stats.viewing import compare, minutes_by_user, summarize
from stats.wishes import Wishes

logger = logging.getLogger(__name__)

_SYNC_INTERVAL = 30 * 60
_USERS_TTL = 600
_USAGE_DAYS = 30

_history = History()
_plex_history = PlexHistory()
_wishes = Wishes(os.path.join(DATA_DIR, "wishes.json"))
_users_cache: Dict[str, Any] = {"at": 0.0, "source": None, "users": []}


def _plays(tautulli: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Tautulli's plays completed with what only Plex noted down."""
    return _plex_history.merged(tautulli, settings_store.get("plex"),
                                settings_store.get("auth").get("admin_id"), _wishes.keys())


def _config(name: str) -> Dict[str, Any]:
    return settings_store.get(name)


def test(name: str, config: Dict[str, Any]) -> str:
    """Version of the service when address and key are right, else ServiceError."""
    return {"tautulli": Tautulli, "seerr": Seerr}[name](config).test()


def detect(app_host: str) -> Dict[str, str]:
    """Addresses of Tautulli and Seerr, looked for next to Plex and next to this app."""
    plex = settings_store.get("plex")
    plex_host = urlsplit(_lan_link_base(plex.get("url") or "", plex.get("plex_server_url") or None)).hostname
    hosts = list(dict.fromkeys(h for h in (plex_host, app_host) if h))
    with ThreadPoolExecutor(max_workers=2) as pool:
        tautulli, seerr = pool.map(lambda client: find(client, hosts), (Tautulli, Seerr))
    return {"tautulli": tautulli, "seerr": seerr}


def users() -> List[Dict[str, Any]]:
    """Everyone known to Tautulli or Seerr, keyed by Plex account id."""
    source = (_config("tautulli"), _config("seerr"))
    if _users_cache["source"] == source and time.monotonic() - _users_cache["at"] < _USERS_TTL:
        return _users_cache["users"]
    found: Dict[str, Dict[str, Any]] = {}
    errors = []
    try:
        for user in Tautulli(source[0]).users():
            ident = str(user.get("user_id") or 0)
            if ident != "0":  # 0 is Tautulli's "Local" placeholder
                found[ident] = {"id": ident, "name": user.get("friendly_name") or user.get("username") or "?",
                                "thumb": _web_url(user.get("thumb"))}
    except ServiceError as exc:
        errors.append(exc)
    try:
        for user in Seerr(source[1]).users():
            if user.get("plexId"):
                ident = str(user["plexId"])
                entry = found.setdefault(ident, {"id": ident, "name": user.get("displayName") or "?", "thumb": ""})
                entry["thumb"] = entry["thumb"] or _web_url(user.get("avatar"))
    except ServiceError as exc:
        errors.append(exc)
    if len(errors) == 2:
        raise errors[0]
    result = sorted(found.values(), key=lambda u: u["name"].casefold())
    if not errors:
        _users_cache.update(at=time.monotonic(), source=source, users=result)
    return result


def users_by_usage() -> List[Dict[str, Any]]:
    """Everyone, most watched time in the last month first; equal times stay in name order."""
    people = users()
    try:
        minutes = minutes_by_user(_plays(_history.rows(_config("tautulli"))), _USAGE_DAYS)
    except ServiceError:
        return people  # without a history the names still have an order
    return sorted(people, key=lambda u: -minutes.get(u["id"], 0.0))


def _web_url(value: Optional[str]) -> str:
    return value if value and value.startswith("https://") else ""


def viewing(user: Optional[str], days: int) -> Dict[str, Any]:
    plays = _plays(_history.rows(_config("tautulli")))
    if user is None:
        return summarize(plays, days, machine_id(), users())
    result = summarize([p for p in plays if p["user"] == user], days, machine_id())
    result["compare"] = compare(plays, user, days)
    return result


def wishes(user: Optional[str]) -> Dict[str, Any]:
    config = _config("seerr")
    notice = None
    try:
        _wishes.sync(config)
    except ServiceError as exc:
        # The stored list outlives an outage, but not a disconnected Seerr.
        if not _wishes.known() or not config.get("api_key"):
            raise
        notice = str(exc)
    try:
        plays = _history.rows(_config("tautulli"))
    except ServiceError as exc:
        plays = []
        notice = f"{exc} – ohne Seh-Status"
    items = _wishes.items(_plays(plays), user, machine_id(), _plex_history.titles())
    if user is None:
        people = {u["id"]: u for u in users()}
        for item in items:
            item["user"] = people.get(item["user_id"])
    return {"items": items, "notice": notice}


def _sync_loop() -> None:
    """Notice deleted wishes even when nobody opens the page. Runs inside the app process."""
    while True:
        time.sleep(_SYNC_INTERVAL)
        if not _config("seerr").get("api_key"):
            continue
        try:
            _wishes.sync(_config("seerr"), force=True)
        except ServiceError as exc:
            logger.warning("Wish sync skipped: %s", exc)
        except Exception:  # noqa: BLE001 — the loop must outlive one bad answer
            logger.exception("Wish sync failed")


def start() -> None:
    threading.Thread(target=_sync_loop, name="wish-sync", daemon=True).start()
