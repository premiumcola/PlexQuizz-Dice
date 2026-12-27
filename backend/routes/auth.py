"""Personal sign-in with a Plex account. Never changes the server's own Plex connection."""
from __future__ import annotations

import requests
from flask import Blueprint, jsonify, session

import plex_tv
from access import current_user, in_setup, machine_id, sign_in
from services import settings_store

bp = Blueprint("auth", __name__, url_prefix="/api/auth")


@bp.get("/me")
def me():
    return jsonify({"user": current_user(), "setup": in_setup()})


@bp.post("/pin")
def create_pin():
    if in_setup():
        return jsonify({"error": "Bitte zuerst Plex in den Einstellungen verbinden"}), 409
    try:
        pin = plex_tv.create_pin()
    except requests.RequestException as exc:
        return plex_tv.error_response(exc)
    # PIN ids are guessable numbers: only the browser that asked for one may redeem it.
    session["pin"] = pin["id"]
    return jsonify({**pin, "client_id": settings_store.ensure_client_id()})


@bp.get("/pin/<int:pin_id>")
def check_pin(pin_id: int):
    if session.get("pin") != pin_id:
        return jsonify({"error": "Anmeldung abgelaufen – bitte erneut versuchen"}), 403
    try:
        token = plex_tv.pin_token(pin_id)
        if not token:
            return jsonify({"user": None})
        server = machine_id()
        if not server:
            return jsonify({"error": "Plex-Server gerade nicht erreichbar"}), 503
        user = plex_tv.fetch_user(token)
        role = plex_tv.server_access(token, server)
    except requests.RequestException as exc:
        return plex_tv.error_response(exc)
    is_admin = role == "owner" or user["id"] == settings_store.get("auth").get("admin_id")
    if not role and not is_admin:
        return jsonify({"error": "Kein Zugriff auf diesen Plex-Server"}), 403
    return jsonify({"user": sign_in(user, is_admin)})


@bp.post("/logout")
def logout():
    session.clear()
    return jsonify({"ok": True})
