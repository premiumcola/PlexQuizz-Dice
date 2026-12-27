"""Plex helper endpoints: actor-thumbnail proxy (token stays server-side)."""
from __future__ import annotations

import logging

from flask import Blueprint, jsonify

from plex_client import _lan_link_base
from routes.library import proxy_plex_image
from services import library_cache, plex_client, settings_store

logger = logging.getLogger(__name__)
bp = Blueprint("plex", __name__, url_prefix="/api/plex")


@bp.get("/connection-info")
def connection_info():
    """Active Plex connection: manual override vs auto-discovery, the base URL in use
    (never the token), and a quick reachability probe."""
    plex = settings_store.get("plex")
    manual = (plex.get("plex_server_url") or "").strip()
    url = manual or (plex.get("url") or "")
    mode = "manual" if manual else "auto"
    link_base = _lan_link_base(plex.get("url") or "", manual or None)
    reachable = False
    if url and plex.get("token"):
        try:
            plex_client.connect_from_settings(plex, timeout=5)
            reachable = True
        except Exception as exc:  # noqa: BLE001 — unreachable is a normal, reported state
            logger.info("connection-info: Plex unreachable (%s)", exc)
    return jsonify({"mode": mode, "url": url, "reachable": reachable, "link_base": link_base})


@bp.get("/thumb/<kind>/<key>")
def person_thumb(kind: str, key: str):
    """Proxy a Plex actor/crew portrait. ``key`` resolves to a raw thumb that may be a
    server-relative path (needs the token) or a full plex.tv static URL. ``kind`` is
    ``actor`` or ``crew`` — both share one key space."""
    raw = library_cache.person_thumb_raw(key)
    if not raw:
        return jsonify({"error": "not found"}), 404
    return proxy_plex_image(raw)
