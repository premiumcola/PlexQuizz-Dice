"""HTTP clients for Tautulli and Seerr. API keys never reach a log line or an error message."""
from __future__ import annotations

import logging
from typing import Any, Dict, List, Tuple, Type

import requests

logger = logging.getLogger(__name__)

_TIMEOUT = 30
_PAGE = 500
_PROBE_TIMEOUT = 3


class ServiceError(Exception):
    """A failed call, with a message that is safe to show."""


class _Client:
    name = ""
    port = 0
    probe = ""  # path that answers without a key

    def __init__(self, config: Dict[str, Any]) -> None:
        self._url = (config.get("url") or "").strip().rstrip("/")
        self._key = (config.get("api_key") or "").strip()
        if not self._url or not self._key:
            raise ServiceError(f"{self.name} ist noch nicht verbunden")
        if not self._url.startswith(("http://", "https://")):
            self._url = f"http://{self._url}"

    def _get(self, path: str, **kwargs: Any) -> Any:
        try:
            resp = requests.get(f"{self._url}{path}", timeout=_TIMEOUT, **kwargs)
        except requests.RequestException as exc:
            # str(exc) would contain the full URL, which for Tautulli includes the API key.
            logger.warning("%s unreachable: %s", self.name, type(exc).__name__)
            raise ServiceError(f"{self.name} ist nicht erreichbar") from None
        if resp.status_code in (401, 403):
            raise ServiceError(f"{self.name} lehnt den API-Schlüssel ab")
        if resp.status_code == 404:
            raise ServiceError(f"{self.name} kennt den Eintrag nicht")
        try:
            data = resp.json()
        except ValueError:
            raise ServiceError(f"Unter dieser Adresse antwortet kein {self.name}") from None
        if resp.status_code >= 400 and self.name != "Tautulli":
            raise ServiceError(f"{self.name} meldet Fehler {resp.status_code}")
        return data


def find(client: Type[_Client], hosts: List[str]) -> str:
    """Address of the service when it runs on its usual port on one of ``hosts``, else empty."""
    for host in hosts:
        url = f"http://{host}:{client.port}"
        try:
            data = requests.get(f"{url}{client.probe}", timeout=_PROBE_TIMEOUT).json()
        except (requests.RequestException, ValueError):
            continue
        # Each status answer has one field the other service lacks.
        if isinstance(data, dict) and {"Tautulli": "result", "Seerr": "commitTag"}[client.name] in data:
            return url
    return ""


class Tautulli(_Client):
    name = "Tautulli"
    port = 8181
    probe = "/status"

    def _cmd(self, cmd: str, **params: Any) -> Any:
        data = self._get("/api/v2", params={"apikey": self._key, "cmd": cmd, **params})
        response = data.get("response") if isinstance(data, dict) else None
        if not response:
            raise ServiceError("Unter dieser Adresse antwortet kein Tautulli")
        if response.get("result") != "success":
            message = str(response.get("message") or "")
            if "apikey" in message.lower():
                raise ServiceError("Tautulli lehnt den API-Schlüssel ab")
            raise ServiceError(f"Tautulli meldet: {message or 'Fehler'}")
        return response.get("data")

    def test(self) -> str:
        return (self._cmd("get_tautulli_info") or {}).get("tautulli_version") or ""

    def users(self) -> List[Dict[str, Any]]:
        return self._cmd("get_users") or []

    def history(self, start: int, length: int, **filters: Any) -> Tuple[List[Dict[str, Any]], int]:
        """One page of single plays, newest first, plus the number of matching plays."""
        data = self._cmd("get_history", grouping=0, include_activity=0, order_column="date",
                         order_dir="desc", start=start, length=length, **filters) or {}
        return data.get("data") or [], int(data.get("recordsFiltered") or 0)


class Seerr(_Client):
    name = "Seerr"
    port = 5055
    probe = "/api/v1/status"

    def _api(self, path: str, **params: Any) -> Any:
        return self._get(f"/api/v1{path}", params=params, headers={"X-Api-Key": self._key})

    def test(self) -> str:
        self._api("/auth/me")  # needs a valid key, unlike /status
        return self._api("/status").get("version") or ""

    def _all(self, path: str, **params: Any) -> List[Dict[str, Any]]:
        out: Dict[int, Dict[str, Any]] = {}
        skip = 0
        while True:
            page = self._api(path, take=_PAGE, skip=skip, **params)
            results = page.get("results") or []
            out.update({r["id"]: r for r in results})
            skip += _PAGE
            total = int((page.get("pageInfo") or {}).get("results") or 0)
            if not results or skip >= total:
                break
        # A partial list would make existing requests look deleted.
        if len(out) < total:
            raise ServiceError("Seerr hat nicht alle Einträge geliefert")
        return list(out.values())

    def requests(self) -> List[Dict[str, Any]]:
        return self._all("/request", filter="all", sort="added", sortDirection="asc")

    def users(self) -> List[Dict[str, Any]]:
        return self._all("/user")

    def details(self, media_type: str, tmdb_id: int) -> Dict[str, Any]:
        return self._api(f"/{media_type}/{tmdb_id}", language="de")
