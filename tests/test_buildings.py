import json
import unittest
from pathlib import Path
from shapely.geometry import box, Polygon, MultiPolygon, Point
from scripts.structure_screen import candidate_point, food_evidence


class BuildingScreen(unittest.TestCase):
    def test_holes_concavity_and_multiple_parts(self):
        study = box(-1, -1, 10, 10)
        water = box(8, 8, 9, 9)
        courtyard = Polygon(
            box(0, 0, 5, 5).exterior.coords, [box(1, 1, 4, 4).exterior.coords]
        )
        concave = Polygon([(0, 0), (4, 0), (4, 1), (1, 1), (1, 4), (0, 4)])
        for geometry in (courtyard, concave, MultiPolygon([concave, box(5, 5, 6, 6)])):
            self.assertTrue(geometry.covers(candidate_point(geometry, study, water)))
        self.assertFalse(courtyard.covers(Point(2, 2)))
        for invalid in (
            Polygon(),
            Polygon([(0, 0), (1, 1), (0, 1), (1, 0)]),
            water,
            box(-3, -3, 2, 2),
            Point(1, 1),
        ):
            self.assertIsNone(candidate_point(invalid, study, water))

    def test_occupancy_and_mapped_use(self):
        profile = json.loads(Path("config/discovery-structures.json").read_text())
        cafe = {"name": "Cafe A", "category": "coffee_shop", "tags": []}
        self.assertFalse(food_evidence([cafe], "residential", None, profile))
        self.assertFalse(food_evidence([cafe, cafe], None, None, profile))
        self.assertEqual(
            len(food_evidence([cafe, {**cafe, "name": "Cafe B"}], None, None, profile)),
            2,
        )
        self.assertFalse(food_evidence([], "commercial", None, profile))
