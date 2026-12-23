"""Weather risk classification using the provided risk and load rules.

Levels are ordered integers so they can be compared, maxed, and averaged:
0 Low, 1 Moderate, 2 High, 3 Severe, 4 No Travel.

Band boundaries are lower-inclusive (e.g. wind 25-34 mph is Moderate means 25 <= w < 35;
rain 0.25 in/hr is High). The top "No Travel" rain/snow bands are strictly greater than
the Severe ceiling, as written in the spec (> 1.00 in/hr rain, > 3.0 in/hr snow).
"""

from dataclasses import dataclass, field

LOW, MODERATE, HIGH, SEVERE, NO_TRAVEL = range(5)
LEVEL_NAMES = ["Low", "Moderate", "High", "Severe", "No Travel"]

# (lower bound of Moderate, High, Severe, No Travel)
WIND_MPH = (25.0, 35.0, 45.0, 55.0)
RAIN_IN_HR = (0.10, 0.25, 0.50, 1.00)
SNOW_IN_HR = (0.5, 1.0, 2.0, 3.0)

LOAD_NO_TRAVEL_LB = 30_000  # 45-54 mph wind with load > 30,000 lb
LOAD_SEVERE_LB = 40_000  # 35-44 mph wind with load > 40,000 lb


def _band(value: float, bounds: tuple[float, float, float, float], strict_top: bool) -> int:
    moderate, high, severe, no_travel = bounds
    if value >= no_travel and (value > no_travel or not strict_top):
        return NO_TRAVEL
    if value >= severe:
        return SEVERE
    if value >= high:
        return HIGH
    if value >= moderate:
        return MODERATE
    return LOW


def wind_level(mph: float) -> int:
    return _band(mph, WIND_MPH, strict_top=False)


def rain_level(in_hr: float) -> int:
    return _band(in_hr, RAIN_IN_HR, strict_top=True)


def snow_level(in_hr: float) -> int:
    return _band(in_hr, SNOW_IN_HR, strict_top=True)


@dataclass
class Assessment:
    level: int
    wind_level: int
    rain_level: int
    snow_level: int
    reasons: list[str] = field(default_factory=list)


def assess(wind_mph: float, rain_in_hr: float, snow_in_hr: float, load_lb: float) -> Assessment:
    w, r, s = wind_level(wind_mph), rain_level(rain_in_hr), snow_level(snow_in_hr)
    level = max(w, r, s)
    reasons: list[str] = []

    if w > LOW:
        reasons.append(f"Wind {wind_mph:.0f} mph ({LEVEL_NAMES[w]})")
    if r > LOW:
        reasons.append(f"Rain {rain_in_hr:.2f} in/hr ({LEVEL_NAMES[r]})")
    if s > LOW:
        reasons.append(f"Snow {snow_in_hr:.2f} in/hr ({LEVEL_NAMES[s]})")

    # Load rules: heavier trucks are escalated at lower wind speeds.
    if WIND_MPH[2] <= wind_mph < WIND_MPH[3] and load_lb > LOAD_NO_TRAVEL_LB:
        if level < NO_TRAVEL:
            reasons.append(f"Load {load_lb:,.0f} lb > 30,000 lb in 45-54 mph wind (No Travel)")
        level = NO_TRAVEL
    elif WIND_MPH[1] <= wind_mph < WIND_MPH[2] and load_lb > LOAD_SEVERE_LB:
        if level < SEVERE:
            reasons.append(f"Load {load_lb:,.0f} lb > 40,000 lb in 35-44 mph wind (Severe)")
        level = max(level, SEVERE)

    return Assessment(level=level, wind_level=w, rain_level=r, snow_level=s, reasons=reasons)


def _continuous(value: float, bounds: tuple[float, float, float, float]) -> float:
    """Map a reading onto a 0-4.99 scale where floor(score) equals the band level."""
    edges = (0.0, *bounds)
    for i in range(4):
        lo, hi = edges[i], edges[i + 1]
        if value < hi:
            return i + (value - lo) / (hi - lo)
    over = (value - bounds[3]) / max(bounds[3], 1e-9)
    return min(4.99, 4 + over)


def risk_score(wind_mph: float, rain_in_hr: float, snow_in_hr: float, load_lb: float) -> float:
    """Continuous score used for smooth heatmap shading, consistent with `assess` levels."""
    a = assess(wind_mph, rain_in_hr, snow_in_hr, load_lb)
    score = max(
        _continuous(wind_mph, WIND_MPH),
        _continuous(rain_in_hr, RAIN_IN_HR),
        _continuous(snow_in_hr, SNOW_IN_HR),
    )
    # Never shade below the discrete level (load rules can escalate it); keep within the band.
    if score < a.level:
        score = float(a.level)
    if score >= a.level + 1:
        score = a.level + 0.99
    return round(score, 2)
