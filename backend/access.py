"""Who may do what: the signed-in Plex user (session cookie) and the admin guard.

Dice and quiz stay open to everyone who reaches the app. Statistics need a login, and changing
the configuration needs the server owner. Until the first Plex connection exists the app is in
setup mode, where the settings are open, because nobody can be identified yet.
"""
from __future__ import annotations

import logging
import os
import secrets
from datetime import timedelta
from typing import Any, Dict, Optional

from flask import Flask, jsonify, request, session

from services import DATA_DIR, library_cache, plex_client, settings_store

logger = logging.getLogger(__name__)

# (method, path) of everything that changes the configuration or starts expensive jobs.
_ADMIN_ONLY = {
    ("POST", "/api/plex/discover"),
    ("POST", "/api/plex/test"),
    ("GET", "/api/plex/connection-info"),
    ("POST", "/api/cache/ai/clear"),
    ("POST", "/api/themes/enrich"),
    ("POST", "/api/themes/retry-previews"),
    ("POST", "/api/series/rescan"),
    ("POST", "/api/library/refresh"),
    ("POST", "/api/quiz/config"),
}
_ADMIN_PREFIXES = ("/api/plex/auth/", "/api/stats/test/", "/api/stats/detect")


def _secret_key() -> str:
    """Cookie signing key, created once and kept in /data so logins survive a redeploy."""
    path = os.path.join(DATA_DIR, "session.key")
    try:
        with open(path, "r", encoding="utf-8") as fh:
            key = fh.read().strip()
        if key:
            return key
    except OSError:
        pass
    key = secrets.token_hex(32)
    try:
        fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(key)
    except OSError as exc:
        logger.error("Cannot store the session key, logins end with a restart: %s", exc)
    return key


def in_setup() -> bool:
    """True until Plex was connected once. A later disconnect does not reopen the settings."""
    data = settings_store.all()
    return not data["plex"].get("token") and not data["auth"].get("admin_id")


def current_user() -> Optional[Dict[str, Any]]:
    return session.get("user")


def can_manage() -> bool:
    user = current_user()
    return in_setup() or bool(user and user.get("is_admin"))


def sign_in(user: Dict[str, Any], is_admin: bool) -> Dict[str, Any]:
    """Start a session; the first admin is remembered as the owner of this installation."""
    if is_admin and not settings_store.get("auth").get("admin_id"):
        settings_store.update({"auth": {"admin_id": user["id"]}})
    session.clear()
    session.permanent = True
    session["user"] = {
        "id": user["id"], "name": user["username"], "thumb": user["thumb"], "is_admin": is_admin,
    }
    logger.info("Signed in %s (admin=%s)", user["username"], is_admin)
    return session["user"]


def machine_id() -> Optional[str]:
    """Identifier of the configured Plex server; stored, so it survives Plex being offline."""
    plex = settings_store.get("plex")
    if plex.get("machine_id"):
        return plex["machine_id"]
    found = None
    try:
        found = plex_client.connect_from_settings(plex, timeout=8).machineIdentifier
    except Exception as exc:  # noqa: BLE001 — offline Plex: fall back to the cached library
        logger.warning("Plex server id lookup failed: %s", exc)
        found = next((m["machineIdentifier"] for m in library_cache.movies() if m.get("machineIdentifier")), None)
        return found
    settings_store.set_plex(machine_id=found)
    return found


def _guard():
    path = request.path.rstrip("/")
    restricted = (request.method, path) in _ADMIN_ONLY or path.startswith(_ADMIN_PREFIXES)
    if restricted and not can_manage():
        return jsonify({"error": "Nur für den Admin"}), 403
    return None


def init_app(app: Flask) -> None:
    app.secret_key = _secret_key()
    app.config.update(
        SESSION_COOKIE_NAME="plexdice_session",
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        # Rolling, but renewed only by /api/auth/me (every app start): if each response carried the
        # cookie, one still running at logout would sign the person in again.
        SESSION_REFRESH_EACH_REQUEST=False,
        PERMANENT_SESSION_LIFETIME=timedelta(days=90),
    )
    app.before_request(_guard)
