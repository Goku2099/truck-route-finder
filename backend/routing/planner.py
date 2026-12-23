"""Checkpoint sampling, per-route risk summaries, and route recommendation."""

import bisect
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from .geo import LatLon, lerp, simplify
from .risk import LEVEL_NAMES, NO_TRAVEL, SEVERE, assess
from .routes import Route, fetch_routes
from .weather import fetch_hourly

SIMPLIFY_TOLERANCE_DEG = 0.0008  # ~90 m; keeps map geometry light without visible change


@dataclass
class Checkpoint:
    mile: float
    point: LatLon
    hours: float  # hours after departure


def _cumulative(values: list[float]) -> list[float]:
    out = [0.0]
    for v in values:
        out.append(out[-1] + v)
    return out


def sample_checkpoints(route: Route, interval_mi: float) -> list[Checkpoint]:
    """A checkpoint every `interval_mi` along the route, plus origin and destination."""
    cum_mi = _cumulative(route.seg_miles)
    cum_h = _cumulative(route.seg_hours)
    total = cum_mi[-1]

    miles = [i * interval_mi for i in range(int(total // interval_mi) + 1)]
    if total - miles[-1] > interval_mi * 0.25 or len(miles) == 1:
        miles.append(total)
    else:
        miles[-1] = total  # merge a tiny final stub into the destination checkpoint

    checkpoints = []
    for m in miles:
        i = min(max(bisect.bisect_right(cum_mi, m) - 1, 0), len(route.seg_miles) - 1)
        seg = route.seg_miles[i]
        t = 0.0 if seg == 0 else min(1.0, (m - cum_mi[i]) / seg)
        checkpoints.append(
            Checkpoint(
                mile=m,
                point=lerp(route.coords[i], route.coords[i + 1], t),
                hours=cum_h[i] + route.seg_hours[i] * t,
            )
        )
    return checkpoints


def coverage_miles(miles: list[float]) -> list[float]:
    """Miles each checkpoint represents: from the midpoint before it to the midpoint after it."""
    out = []
    for i, m in enumerate(miles):
        lo = (miles[i - 1] + m) / 2 if i > 0 else m
        hi = (m + miles[i + 1]) / 2 if i < len(miles) - 1 else m
        out.append(hi - lo)
    return out


def recommendation_key(summary: dict) -> tuple:
    """Lower is better. No Travel miles rank ahead of Severe as the most critical exposure."""
    by_level = summary["milesByLevel"]
    return (
        round(by_level["No Travel"], 1),
        round(by_level["Severe"], 1),
        round(by_level["High"], 1),
        round(summary["avgRisk"], 3),
        summary["durationHours"],
    )


def explain(best: dict, others: list[dict]) -> str:
    if not others:
        return "Only one viable route was found."
    labels = ["No Travel miles", "Severe miles", "High miles", "average risk", "travel time"]
    reasons = []
    for other in others:
        a, b = recommendation_key(best), recommendation_key(other)
        for idx, (x, y) in enumerate(zip(a, b)):
            if x != y:
                if idx == 4:
                    reasons.append(f"{(y - x) * 60:.0f} min faster than {other['label']}")
                elif idx == 3:
                    reasons.append(f"lower average risk than {other['label']} ({x:.2f} vs {y:.2f})")
                else:
                    reasons.append(f"fewer {labels[idx]} than {other['label']} ({x:.0f} vs {y:.0f})")
                break
        else:
            reasons.append(f"ties {other['label']} on every criterion")
    return "Recommended: " + "; ".join(reasons) + "."


def _segments(route: Route, checkpoints: list[Checkpoint], levels: list[int]) -> list[dict]:
    """Split simplified geometry into runs colored by the covering checkpoint's risk level."""
    keep = simplify(route.coords, SIMPLIFY_TOLERANCE_DEG)
    cum_mi = _cumulative(route.seg_miles)
    bounds = [(checkpoints[i].mile + checkpoints[i + 1].mile) / 2 for i in range(len(checkpoints) - 1)]

    segments: list[dict] = []
    for idx in keep:
        p = [round(route.coords[idx][0], 5), round(route.coords[idx][1], 5)]
        level = levels[bisect.bisect_right(bounds, cum_mi[idx])]
        if segments and segments[-1]["level"] == level:
            segments[-1]["coords"].append(p)
            continue
        if segments:
            segments[-1]["coords"].append(p)  # close the previous run at the joint
        segments.append({"level": level, "coords": [p]})
    return [s for s in segments if len(s["coords"]) > 1]


def plan_trip(origin: LatLon, dest: LatLon, departure: datetime, load_lb: float, interval_mi: float) -> dict:
    routes = fetch_routes(origin, dest)
    sampled = [sample_checkpoints(r, interval_mi) for r in routes]

    start = departure.astimezone(timezone.utc).replace(minute=0, second=0, microsecond=0)
    offset_h = (departure - start).total_seconds() / 3600
    hours_needed = int(max(r.duration_h for r in routes) + offset_h) + 2

    all_points = [cp.point for cps in sampled for cp in cps]
    series = fetch_hourly(all_points, start, hours_needed)

    results = []
    cursor = 0
    for idx, (route, cps) in enumerate(zip(routes, sampled)):
        cover = coverage_miles([cp.mile for cp in cps])
        miles_by_level = {name: 0.0 for name in LEVEL_NAMES}
        checkpoints_out, levels = [], []
        risk_mile_sum = 0.0

        for cp, miles in zip(cps, cover):
            eta = departure + timedelta(hours=cp.hours)
            wx = series[cursor].at(round(offset_h + cp.hours))
            cursor += 1
            a = assess(wx["windMph"], wx["rainInHr"], wx["snowInHr"], load_lb)
            levels.append(a.level)
            miles_by_level[LEVEL_NAMES[a.level]] += miles
            risk_mile_sum += a.level * miles
            checkpoints_out.append(
                {
                    "mile": round(cp.mile, 1),
                    "lat": round(cp.point[0], 5),
                    "lon": round(cp.point[1], 5),
                    "eta": eta.isoformat(),
                    "hoursFromDeparture": round(cp.hours, 3),
                    "level": a.level,
                    "levelName": LEVEL_NAMES[a.level],
                    "reasons": a.reasons,
                    "coverageMiles": round(miles, 2),
                    **{k: round(v, 2) if isinstance(v, float) else v for k, v in wx.items()},
                }
            )

        label = f"Route {chr(65 + idx)}"
        results.append(
            {
                "id": chr(97 + idx),
                "label": label,
                "via": route.name,
                "distanceMiles": round(route.distance_mi, 1),
                "durationHours": round(route.duration_h, 3),
                "arrival": (departure + timedelta(hours=route.duration_h)).isoformat(),
                "milesByLevel": {k: round(v, 1) for k, v in miles_by_level.items()},
                "avgRisk": round(risk_mile_sum / max(route.distance_mi, 1e-9), 3),
                "maxLevel": max(levels),
                "noTravel": max(levels) >= NO_TRAVEL,
                "checkpoints": checkpoints_out,
                "segments": _segments(route, cps, levels),
            }
        )

    ranked = sorted(results, key=recommendation_key)
    best = ranked[0]
    for rank, r in enumerate(ranked, start=1):
        r["rank"] = rank

    lats = [c[0] for s in results for seg in s["segments"] for c in seg["coords"]]
    lons = [c[1] for s in results for seg in s["segments"] for c in seg["coords"]]

    return {
        "departure": departure.isoformat(),
        "loadLb": load_lb,
        "intervalMiles": interval_mi,
        "routes": results,
        "recommendedId": best["id"],
        "recommendation": explain(best, [r for r in ranked if r is not best]),
        "warning": (
            "Every route crosses No Travel conditions at this departure time; consider delaying."
            if all(r["noTravel"] for r in results)
            else ("Recommended route still includes Severe conditions." if best["maxLevel"] >= SEVERE else None)
        ),
        "bounds": [[min(lats), min(lons)], [max(lats), max(lons)]],
    }
