"""Eligibility predicates used before a building can supply a candidate pin."""


def candidate_point(geom, study, exclusions):
    if (
        geom.geom_type not in ("Polygon", "MultiPolygon")
        or geom.is_empty
        or not geom.is_valid
        or not study.covers(geom)
        or exclusions.intersects(geom)
    ):
        return None
    point = geom.representative_point()
    return point if geom.covers(point) else None


def food_evidence(occupants, subtype, kind, profile):
    if (subtype and subtype not in profile["compatibleSubtypes"]) or (
        kind and kind not in profile["compatibleClasses"]
    ):
        return []
    food = [
        p
        for p in occupants
        if any(
            t in profile["foodServiceTags"]
            for t in [p.get("category"), p.get("basic"), *p["tags"]]
        )
    ]
    operators = {(p.get("name") or "").casefold().strip() for p in food} - {""}
    if (
        not subtype
        and not kind
        and len(operators) < profile["unclassifiedMinimumDistinctFoodOperators"]
    ):
        return []
    return food
