"""Personal sign-in with a Plex account. Never changes the server's own Plex connection."""
from __future__ import annotations

from typing import Optional

import requests
from flask import Blueprint, jsonify, session

import plex_tv
from access import current_user, in_setup, machine_id, sign_in
from services import settings_store

bp = Blueprint("auth", __name__, url_prefix="/api/auth")


@bp.get("/me")
def me():
    session.modified = bool(session)  # restarts the 90 days
    return jsonify({"user": current_user(), "setup": in_setup()})


def _connected_account() -> Optional[str]:
    """Id of the admin; for installations from before the login, the account Plex is connected with."""
    admin_id = settings_store.get("auth").get("admin_id")
    if admin_id:
        return admin_id
    token = settings_store.get("plex").get("token")
    try:
        return plex_tv.fetch_user(token)["id"] if token else None
    except requests.RequestException:
        return None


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
        user = plex_tv.fetch_user(token)
        server = machine_id()
        role = plex_tv.server_access(token, server) if server else None
        # The connected account may always sign in, or a wrong server address could never be fixed.
        is_admin = role == "owner" or user["id"] == _connected_account()
    except requests.RequestException as exc:
        return plex_tv.error_response(exc)
    if not server and not is_admin:
        return jsonify({"error": "Plex-Server gerade nicht erreichbar"}), 503
    if not role and not is_admin:
        return jsonify({"error": "Kein Zugriff auf diesen Plex-Server"}), 403
    return jsonify({"user": sign_in(user, is_admin)})


@bp.post("/logout")
def logout():
    session.clear()
    return jsonify({"ok": True})
