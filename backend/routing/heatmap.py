"""Gridded 0-48 h risk forecast over the trip corridor's bounding box."""

import math
from datetime import datetime, timezone

from .risk import risk_score
from .weather import fetch_hourly

HEATMAP_HOURS = 49  # hour 0 through hour 48 inclusive
TARGET_CELLS = 160
PAD_RATIO = 0.12


def grid_shape(south: float, west: float, north: float, east: float) -> tuple[int, int]:
    mid_lat = math.radians((south + north) / 2)
    width = max((east - west) * math.cos(mid_lat), 0.1)
    height = max(north - south, 0.1)
    cols = round(math.sqrt(TARGET_CELLS * width / height))
    cols = max(4, min(24, cols))
    rows = max(4, min(24, round(TARGET_CELLS / cols)))
    return rows, cols


def build_heatmap(bounds: tuple[float, float, float, float], departure: datetime, load_lb: float) -> dict:
    south, west, north, east = bounds
    pad_lat = max((north - south) * PAD_RATIO, 0.3)
    pad_lon = max((east - west) * PAD_RATIO, 0.3)
    south, north = max(-85.0, south - pad_lat), min(85.0, north + pad_lat)
    west, east = west - pad_lon, east + pad_lon

    rows, cols = grid_shape(south, west, north, east)
    cell_lat, cell_lon = (north - south) / rows, (east - west) / cols
    # Row 0 is the northern edge so the grid maps directly onto image pixels.
    points = [
        (north - (r + 0.5) * cell_lat, west + (c + 0.5) * cell_lon) for r in range(rows) for c in range(cols)
    ]

    start = departure.astimezone(timezone.utc).replace(minute=0, second=0, microsecond=0)
    series = fetch_hourly(points, start, HEATMAP_HOURS)

    frames = []
    for h in range(HEATMAP_HOURS):
        frame = []
        for s in series:
            wx = s.at(h)
            frame.append(risk_score(wx["windMph"], wx["rainInHr"], wx["snowInHr"], load_lb))
        frames.append(frame)

    return {
        "start": start.isoformat(),
        "hours": HEATMAP_HOURS,
        "rows": rows,
        "cols": cols,
        "bounds": [[south, west], [north, east]],
        "frames": frames,
    }
