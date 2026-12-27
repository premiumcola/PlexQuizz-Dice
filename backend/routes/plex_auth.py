"""Plex OAuth PIN flow that connects the SERVER account (Settings > Plex, admin only)."""
from __future__ import annotations

import logging

import requests
from flask import Blueprint, jsonify, session

import plex_tv
from access import current_user, in_setup, sign_in
from services import settings_store

logger = logging.getLogger(__name__)
bp = Blueprint("plex_auth", __name__, url_prefix="/api/plex/auth")


@bp.post("/pin")
def create_pin():
    """Request a fresh login PIN from plex.tv."""
    try:
        pin = plex_tv.create_pin()
    except requests.RequestException as exc:
        return plex_tv.error_response(exc)
    session["server_pin"] = pin["id"]
    return jsonify(pin)


@bp.get("/pin/<int:pin_id>")
def check_pin(pin_id: int):
    """Poll a PIN; once claimed, persist the token + user and report success."""
    # Otherwise a link to a PIN that somebody else approved would swap the server's account.
    if session.get("server_pin") != pin_id:
        return jsonify({"error": "Anmeldung abgelaufen – bitte erneut versuchen"}), 403
    try:
        token = plex_tv.pin_token(pin_id)
        if not token:
            return jsonify({"ok": False, "pending": True})
        user = plex_tv.fetch_user(token)
    except requests.RequestException as exc:
        return plex_tv.error_response(exc)
    # Whoever connects Plex for the first time becomes the admin; read before the token is stored.
    first_run = in_setup()
    settings_store.set_plex(token=token, user=user)
    if first_run or not current_user():
        sign_in(user, True)
    logger.info("Plex login succeeded for %s", user["username"] or "unknown")
    return jsonify({"ok": True, "user": user})


@bp.post("/logout")
def logout():
    """Forget the stored Plex token and user."""
    settings_store.set_plex(token="", user=None)
    return jsonify({"ok": True})


@bp.post("/client-id")
def ensure_client_id():
    """Return the stable client identifier, generating one if settings lost it.

    The frontend calls this before building the auth URL: an empty clientID makes
    plex.tv silently reject the login, so we guarantee a value server-side first.
    """
    return jsonify({"client_id": settings_store.ensure_client_id()})
