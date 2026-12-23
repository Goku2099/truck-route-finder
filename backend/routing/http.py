"""Small JSON-over-HTTP client built on the standard library."""

import json
import urllib.error
import urllib.parse
import urllib.request

from django.conf import settings


class UpstreamError(Exception):
    """An external API (routing, weather, geocoding) failed or returned bad data."""


def get_json(url: str, params: dict | None = None, timeout: float = 20.0):
    if params:
        url = f"{url}?{urllib.parse.urlencode(params, safe=',:')}"
    request = urllib.request.Request(
        url, headers={"User-Agent": settings.HTTP_USER_AGENT, "Accept": "application/json"}
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = ""
        try:
            body = exc.read().decode("utf-8")[:300]
        except Exception:  # noqa: BLE001 - best-effort diagnostics only
            pass
        if exc.code == 429:
            raise UpstreamError("Upstream rate limit reached. Please retry in a minute.") from exc
        # OSRM returns structured errors with 400 (e.g. NoRoute); surface them to the caller.
        try:
            return json.loads(body)
        except ValueError:
            raise UpstreamError(f"Upstream HTTP {exc.code}: {body}") from exc
    except (urllib.error.URLError, TimeoutError, ValueError) as exc:
        raise UpstreamError(f"Upstream request failed: {exc}") from exc
