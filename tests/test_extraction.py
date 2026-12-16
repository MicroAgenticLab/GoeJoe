import unittest
from scripts.normalize_places import normalize


class NormalizationTest(unittest.TestCase):
    def test_ids_coordinates_and_nullable_attributes(self):
        def row(ident, longitude):
            return (
                ident,
                longitude,
                30.2,
                "Fixture venue",
                "coffee_shop",
                None,
                ["food_and_drink"],
                [],
                None,
                None,
                None,
                None,
                None,
                None,
                [{"dataset": "fixture"}],
            )

        records, missing, duplicates, rejected = normalize(
            [
                row("one", -97),
                row("one", -97),
                row("two", -97),
                row("bad", float("nan")),
            ]
        )
        self.assertEqual(set(records), {"one", "two"})
        self.assertEqual((duplicates, rejected), (1, 1))
        self.assertEqual(missing["phone"], 2)
        self.assertNotIn("phone", records["one"])
        self.assertEqual(records["one"]["sources"], ["fixture"])
