"""Hourly forecasts from Open-Meteo for many points in a few batched requests."""

import hashlib
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import datetime, timedelta

from django.conf import settings
from django.core.cache import cache

from .geo import LatLon
from .http import UpstreamError, get_json

BATCH_SIZE = 100
CACHE_SECONDS = 15 * 60
HOURLY_VARS = "wind_speed_10m,wind_gusts_10m,rain,snowfall,temperature_2m,weather_code"


@dataclass
class HourlySeries:
    """Hourly values for one point, index 0 == `start` hour (UTC)."""

    wind_mph: list[float]
    gust_mph: list[float]
    rain_in: list[float]
    snow_in: list[float]
    temp_f: list[float]
    code: list[int]

    def at(self, index: int) -> dict:
        i = max(0, min(index, len(self.wind_mph) - 1))
        return {
            "windMph": self.wind_mph[i],
            "gustMph": self.gust_mph[i],
            "rainInHr": self.rain_in[i],
            "snowInHr": self.snow_in[i],
            "tempF": self.temp_f[i],
            "weatherCode": self.code[i],
        }


def _nums(values: list | None, n: int) -> list[float]:
    values = values or []
    return [float(v) if v is not None else 0.0 for v in values] + [0.0] * (n - len(values))


def _fetch_batch(points: list[LatLon], start: datetime, end: datetime) -> list[HourlySeries]:
    params = {
        "latitude": ",".join(f"{p[0]:.3f}" for p in points),
        "longitude": ",".join(f"{p[1]:.3f}" for p in points),
        "hourly": HOURLY_VARS,
        "wind_speed_unit": "mph",
        "precipitation_unit": "inch",  # also makes `snowfall` inches
        "temperature_unit": "fahrenheit",
        "timezone": "GMT",
        "start_hour": start.strftime("%Y-%m-%dT%H:%M"),
        "end_hour": end.strftime("%Y-%m-%dT%H:%M"),
    }
    key = "wx:" + hashlib.sha1(repr(sorted(params.items())).encode()).hexdigest()
    data = cache.get(key)
    if data is None:
        data = get_json(settings.OPEN_METEO_URL, params, timeout=25)
        if isinstance(data, dict) and data.get("error"):
            raise UpstreamError(f"Weather API: {data.get('reason', 'unknown error')}")
        cache.set(key, data, CACHE_SECONDS)

    items = data if isinstance(data, list) else [data]
    if len(items) != len(points):
        raise UpstreamError("Weather API returned an unexpected number of locations.")

    hours = int((end - start).total_seconds() // 3600) + 1
    series = []
    for item in items:
        h = item.get("hourly", {})
        series.append(
            HourlySeries(
                wind_mph=_nums(h.get("wind_speed_10m"), hours),
                gust_mph=_nums(h.get("wind_gusts_10m"), hours),
                rain_in=_nums(h.get("rain"), hours),
                snow_in=_nums(h.get("snowfall"), hours),
                temp_f=_nums(h.get("temperature_2m"), hours),
                code=[int(v) for v in _nums(h.get("weather_code"), hours)],
            )
        )
    return series


def fetch_hourly(points: list[LatLon], start: datetime, hours: int) -> list[HourlySeries]:
    """Return one HourlySeries per input point covering [start, start + hours)."""
    end = start + timedelta(hours=max(1, hours) - 1)
    # De-duplicate nearby points (~3 mi) so overlapping routes share requests.
    keys = [(round(p[0] / 0.05) * 0.05, round(p[1] / 0.05) * 0.05) for p in points]
    unique = list(dict.fromkeys(keys))
    batches = [unique[i : i + BATCH_SIZE] for i in range(0, len(unique), BATCH_SIZE)]

    with ThreadPoolExecutor(max_workers=min(4, max(1, len(batches)))) as pool:
        results = list(pool.map(lambda b: _fetch_batch(b, start, end), batches))

    by_key = {k: s for batch, res in zip(batches, results) for k, s in zip(batch, res)}
    return [by_key[k] for k in keys]
