"""Viewing statistics and wishes of the signed-in user; admins may look at everyone."""
from __future__ import annotations

from typing import Optional
from urllib.parse import urlsplit

from flask import Blueprint, jsonify, request

from access import current_user
from routes.library import proxy_plex_image
from services import settings_store
from stats import service
from stats.clients import ServiceError

bp = Blueprint("stats", __name__, url_prefix="/api/stats")

_DAYS = (7, 30, 365)


@bp.before_request
def _require_login():
    if request.endpoint not in ("stats.test_service", "stats.detect") and not current_user():
        return jsonify({"error": "Bitte anmelden"}), 401
    return None


@bp.errorhandler(ServiceError)
def _service_error(exc: ServiceError):
    return jsonify({"error": str(exc)}), 502


def _requested_user() -> tuple[bool, Optional[str]]:
    """(allowed, user id) from ``?user=``; ``all`` is the admin's view over everyone (None)."""
    me = current_user()
    wanted = request.args.get("user") or me["id"]
    return me["is_admin"] or wanted == me["id"], None if wanted == "all" else wanted


@bp.get("/users")
def list_users():
    if not current_user()["is_admin"]:
        return jsonify({"error": "Nur für den Admin"}), 403
    return jsonify({"users": service.users_by_usage()})


@bp.get("/viewing")
def viewing():
    allowed, user = _requested_user()
    if not allowed:
        return jsonify({"error": "Nur für den Admin"}), 403
    days = request.args.get("days", 30, type=int)
    if days not in _DAYS:
        return jsonify({"error": "Unbekannter Zeitraum"}), 400
    return jsonify(service.viewing(user, days))


@bp.get("/wishes")
def wishes():
    allowed, user = _requested_user()
    if not allowed:
        return jsonify({"error": "Nur für den Admin"}), 403
    return jsonify(service.wishes(user))


@bp.get("/thumb/<int:rating_key>")
def thumb(rating_key: int):
    """Small Plex poster by rating key; also covers series, which the library cache lacks."""
    return proxy_plex_image(
        f"/photo/:/transcode?width=300&height=450&minSize=1&url=/library/metadata/{rating_key}/thumb")


@bp.get("/detect")
def detect():
    """Where Tautulli and Seerr answer on the server (admin only, see access.py)."""
    return jsonify(service.detect(urlsplit(request.host_url).hostname or ""))


@bp.post("/test/<name>")
def test_service(name: str):
    """Check address and key before saving (admin only, see access.py). An empty key means the
    stored one, but only for the stored address, so it cannot be sent somewhere else."""
    if name not in ("tautulli", "seerr"):
        return jsonify({"error": "not found"}), 404
    body = request.get_json(silent=True) or {}
    config = {"url": str(body.get("url") or ""), "api_key": str(body.get("api_key") or "")}
    stored = settings_store.get(name)
    if not config["api_key"] and config["url"].strip().rstrip("/") == (stored.get("url") or "").rstrip("/"):
        config["api_key"] = stored.get("api_key") or ""
    return jsonify({"ok": True, "version": service.test(name, config)})
