"""plex.tv account API: login PINs, account lookup and server access checks."""
from __future__ import annotations

import logging
import time
from typing import Any, Dict, Optional

import requests

from services import settings_store

logger = logging.getLogger(__name__)

_BASE = "https://plex.tv/api/v2"
# The name plex.tv knows this app by. The sign-in page sends it again when the person confirms, so
# both must be the same; the frontend takes it from create_pin() instead of naming it itself.
_PRODUCT = "PlexDice"
_TIMEOUT = 15
_RETRIES = 2
_BACKOFF = 0.4
# One shared session so the boot-time IPv4 preference and connection reuse apply
# to every plex.tv call (pin create, pin check, user fetch).
_session = requests.Session()


def _request(method: str, path: str, token: Optional[str] = None, **kwargs: Any) -> Any:
    """Call plex.tv and return its JSON, retrying briefly on transient connection errors."""
    headers = {
        "X-Plex-Product": _PRODUCT,
        "X-Plex-Version": "1.0",
        "X-Plex-Client-Identifier": settings_store.ensure_client_id(),
        "X-Plex-Device": "PlexDice",
        "X-Plex-Device-Name": "PlexDice",
        "X-Plex-Platform": "Web",
        "Accept": "application/json",
    }
    if token:
        headers["X-Plex-Token"] = token
    last_exc: requests.RequestException = requests.exceptions.ConnectionError("no attempt made")
    for attempt in range(_RETRIES + 1):
        try:
            resp = _session.request(method, f"{_BASE}{path}", timeout=_TIMEOUT, headers=headers, **kwargs)
            resp.raise_for_status()
            return resp.json()
        except (requests.exceptions.ConnectionError, requests.exceptions.Timeout) as exc:
            last_exc = exc
            if attempt < _RETRIES:
                logger.warning("plex.tv %s %s failed (attempt %d/%d): %s",
                               method, path, attempt + 1, _RETRIES + 1, exc)
                time.sleep(_BACKOFF * (attempt + 1))
    raise last_exc


def error_response(exc: requests.RequestException) -> tuple[Dict[str, str], int]:
    """German message + status for a failed plex.tv call."""
    logger.warning("plex.tv call failed: %s", exc)
    if isinstance(exc, requests.exceptions.Timeout):
        return {"error": "Zeitüberschreitung beim Plex-Login"}, 504
    if isinstance(exc, requests.exceptions.ConnectionError):
        return {"error": "plex.tv nicht erreichbar — DNS-Problem?"}, 502
    if isinstance(exc, requests.exceptions.HTTPError) and exc.response is not None and exc.response.status_code == 404:
        return {"error": "Anmeldung abgelaufen – bitte erneut versuchen"}, 410
    if isinstance(exc, requests.exceptions.HTTPError):
        return {"error": "plex.tv hat die Anfrage abgelehnt"}, 502
    return {"error": "Plex-Login fehlgeschlagen"}, 502


def create_pin() -> Dict[str, Any]:
    data = _request("POST", "/pins", params={"strong": "true"})
    return {"id": data["id"], "code": data["code"], "product": _PRODUCT}


def pin_token(pin_id: int) -> Optional[str]:
    """The account token once the PIN was claimed, else None."""
    return _request("GET", f"/pins/{pin_id}").get("authToken") or None


def fetch_user(token: str) -> Dict[str, Any]:
    data = _request("GET", "/user", token=token)
    return {
        "id": str(data["id"]),
        "username": data.get("username") or data.get("title") or "",
        "email": data.get("email") or "",
        "thumb": data.get("thumb") or "",
    }


def server_access(token: str, machine_id: str) -> Optional[str]:
    """``"owner"`` or ``"guest"`` for the server with ``machine_id``, None without access."""
    for res in _request("GET", "/resources", token=token):
        if res.get("clientIdentifier") == machine_id:
            return "owner" if res.get("owned") else "guest"
    return None
