"""Refresh supplementary Austin planning-area names from the city's open-data portal."""

import json
from pathlib import Path
import requests
from shapely.geometry import shape, box, mapping
from shapely import set_precision

url = "https://data.austintexas.gov/resource/inrm-c3ee.geojson?$limit=500"
r = requests.get(url, timeout=60)
r.raise_for_status()
region = json.loads(Path("config/region.json").read_text())
w, s, e, n = region["bounds"]
clip = box(w - 0.03, s - 0.03, e + 0.03, n + 0.03)
features = []
for f in r.json()["features"]:
    g = shape(f["geometry"]).intersection(clip).simplify(0.00010)
    if g.is_empty or not g.area:
        continue
    name = f["properties"]["planning_area_name"].title()
    pt = g.representative_point()
    features.append(
        {
            "type": "Feature",
            "properties": {"name": name, "center": [round(pt.x, 5), round(pt.y, 5)]},
            "geometry": mapping(set_precision(g, 0.00001)),
        }
    )
Path("public/data/neighborhoods.json").write_text(
    json.dumps(
        {"type": "FeatureCollection", "features": features}, separators=(",", ":")
    )
)
