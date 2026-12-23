from django.test import SimpleTestCase

from .planner import coverage_miles, recommendation_key, sample_checkpoints
from .risk import HIGH, LOW, MODERATE, NO_TRAVEL, SEVERE, assess, rain_level, risk_score, snow_level, wind_level
from .routes import Route


class RiskBandTests(SimpleTestCase):
    def test_wind_bands(self):
        self.assertEqual([wind_level(v) for v in (24.9, 25, 34.9, 35, 44.9, 45, 54.9, 55)],
                         [LOW, MODERATE, MODERATE, HIGH, HIGH, SEVERE, SEVERE, NO_TRAVEL])

    def test_rain_bands(self):
        self.assertEqual([rain_level(v) for v in (0.09, 0.10, 0.25, 0.50, 1.00, 1.01)],
                         [LOW, MODERATE, HIGH, SEVERE, SEVERE, NO_TRAVEL])

    def test_snow_bands(self):
        self.assertEqual([snow_level(v) for v in (0.4, 0.5, 1.0, 2.0, 3.0, 3.1)],
                         [LOW, MODERATE, HIGH, SEVERE, SEVERE, NO_TRAVEL])

    def test_overall_is_worst_condition(self):
        self.assertEqual(assess(10, 0.3, 0.0, 10_000).level, HIGH)


class LoadRuleTests(SimpleTestCase):
    def test_55_mph_no_travel_any_load(self):
        self.assertEqual(assess(55, 0, 0, 1_000).level, NO_TRAVEL)

    def test_45_54_mph_heavy_load_no_travel(self):
        self.assertEqual(assess(48, 0, 0, 30_001).level, NO_TRAVEL)
        self.assertEqual(assess(48, 0, 0, 30_000).level, SEVERE)

    def test_35_44_mph_heavy_load_severe(self):
        self.assertEqual(assess(40, 0, 0, 40_001).level, SEVERE)
        self.assertEqual(assess(40, 0, 0, 40_000).level, HIGH)

    def test_score_matches_level(self):
        for wind, rain, snow, load in [(10, 0, 0, 1), (40, 0, 0, 45_000), (30, 0.6, 0, 1), (0, 0, 3.5, 1)]:
            self.assertEqual(int(risk_score(wind, rain, snow, load)), assess(wind, rain, snow, load).level)


class RecommendationTests(SimpleTestCase):
    @staticmethod
    def summary(no_travel=0, severe=0, high=0, avg=0.0, hours=10.0):
        return {
            "milesByLevel": {"Low": 0, "Moderate": 0, "High": high, "Severe": severe, "No Travel": no_travel},
            "avgRisk": avg,
            "durationHours": hours,
        }

    def test_priority_order(self):
        s = self.summary
        routes = [
            s(severe=10, hours=5),  # fast but severe
            s(high=50, hours=8),
            s(high=20, avg=1.5, hours=9),
            s(high=20, avg=1.2, hours=12),
        ]
        ranked = sorted(routes, key=recommendation_key)
        self.assertEqual(ranked[0]["avgRisk"], 1.2)
        self.assertEqual(ranked[-1]["milesByLevel"]["Severe"], 10)

    def test_time_breaks_ties(self):
        a, b = self.summary(hours=9), self.summary(hours=8)
        self.assertIs(sorted([a, b], key=recommendation_key)[0], b)


class SamplingTests(SimpleTestCase):
    def test_checkpoints_every_interval_with_destination(self):
        # 100 straight 1-mile segments at 50 mph
        coords = [(0.0, i * 0.01447) for i in range(101)]
        route = Route(coords=coords, seg_miles=[1.0] * 100, seg_hours=[0.02] * 100,
                      distance_mi=100, duration_h=2, name="")
        cps = sample_checkpoints(route, 25)
        self.assertEqual([round(c.mile) for c in cps], [0, 25, 50, 75, 100])
        self.assertAlmostEqual(cps[2].hours, 1.0)
        self.assertAlmostEqual(sum(coverage_miles([c.mile for c in cps])), 100)
