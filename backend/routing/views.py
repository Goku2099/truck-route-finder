"""JSON API views. All input is validated here before reaching the planner."""

import json
import logging
from datetime import datetime, timedelta, timezone

from django.conf import settings
from django.http import HttpRequest, JsonResponse
from django.views.decorators.http import require_GET, require_POST

from .heatmap import build_heatmap
from .http import UpstreamError, get_json
from .planner import plan_trip

logger = logging.getLogger(__name__)

ALLOWED_INTERVALS = (10, 25, 50)
MAX_LOAD_LB = 120_000
MAX_STRAIGHT_LINE_DEG = 40  # rough guard against intercontinental requests


class BadRequest(ValueError):
    pass


def _error(message: str, status: int) -> JsonResponse:
    return JsonResponse({"error": message}, status=status)


def _coord(value, name: str) -> tuple[float, float]:
    if not isinstance(value, dict):
        raise BadRequest(f"{name} must be an object with lat and lon.")
    try:
        lat, lon = float(value["lat"]), float(value["lon"])
    except (KeyError, TypeError, ValueError):
        raise BadRequest(f"{name} must include numeric lat and lon.") from None
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise BadRequest(f"{name} coordinates are out of range.")
    return lat, lon


def _departure(value) -> datetime:
    if not isinstance(value, str) or len(value) > 40:
        raise BadRequest("departure must be an ISO 8601 string.")
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        raise BadRequest("departure must be an ISO 8601 string.") from None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    now = datetime.now(timezone.utc)
    if dt < now - timedelta(hours=6) or dt > now + timedelta(days=7):
        raise BadRequest("Departure must be between 6 hours ago and 7 days from now (forecast range).")
    return dt


def _load(value) -> float:
    try:
        load = float(value)
    except (TypeError, ValueError):
        raise BadRequest("loadLb must be a number.") from None
    if not (0 < load <= MAX_LOAD_LB):
        raise BadRequest(f"loadLb must be between 1 and {MAX_LOAD_LB:,} lb.")
    return load


def _run(fn):
    try:
        return JsonResponse(fn())
    except BadRequest as exc:
        return _error(str(exc), 400)
    except UpstreamError as exc:
        logger.warning("Upstream failure: %s", exc)
        return _error(str(exc), 502)


@require_GET
def health(_request: HttpRequest) -> JsonResponse:
    return JsonResponse({"ok": True})


@require_GET
def geocode(request: HttpRequest) -> JsonResponse:
    query = (request.GET.get("q") or "").strip()
    if len(query) < 3:
        return JsonResponse({"results": []})
    if len(query) > 120:
        return _error("Query too long.", 400)

    def run():
        data = get_json(
            settings.GEOCODER_URL,
            {"q": query, "format": "jsonv2", "limit": 6, "accept-language": "en"},
            timeout=10,
        )
        results = []
        for item in data if isinstance(data, list) else []:
            try:
                lat, lon = float(item["lat"]), float(item["lon"])
            except (KeyError, TypeError, ValueError):
                continue
            results.append({"label": item.get("display_name", query), "lat": lat, "lon": lon})
        return {"results": results}

    return _run(run)


@require_POST
def plan(request: HttpRequest) -> JsonResponse:
    def run():
        try:
            body = json.loads(request.body or b"{}")
        except ValueError:
            raise BadRequest("Body must be valid JSON.") from None
        if not isinstance(body, dict):
            raise BadRequest("Body must be a JSON object.")

        origin = _coord(body.get("origin"), "origin")
        dest = _coord(body.get("destination"), "destination")
        if abs(origin[0] - dest[0]) + abs(origin[1] - dest[1]) < 0.01:
            raise BadRequest("Origin and destination are the same place.")
        if abs(origin[0] - dest[0]) > MAX_STRAIGHT_LINE_DEG or abs(origin[1] - dest[1]) > MAX_STRAIGHT_LINE_DEG * 2:
            raise BadRequest("Trip is too long for a single forecast window.")

        interval = body.get("intervalMiles")
        if interval not in ALLOWED_INTERVALS:
            raise BadRequest("intervalMiles must be 10, 25, or 50.")

        return plan_trip(origin, dest, _departure(body.get("departure")), _load(body.get("loadLb")), float(interval))

    return _run(run)


@require_GET
def heatmap(request: HttpRequest) -> JsonResponse:
    def run():
        try:
            south, west, north, east = (float(v) for v in request.GET.get("bbox", "").split(","))
        except ValueError:
            raise BadRequest("bbox must be south,west,north,east.") from None
        if not (-90 <= south < north <= 90 and -180 <= west < east <= 180):
            raise BadRequest("bbox is out of range.")
        if north - south > MAX_STRAIGHT_LINE_DEG or east - west > MAX_STRAIGHT_LINE_DEG * 2:
            raise BadRequest("bbox is too large.")
        return build_heatmap(
            (south, west, north, east),
            _departure(request.GET.get("departure")),
            _load(request.GET.get("loadLb")),
        )

    return _run(run)
