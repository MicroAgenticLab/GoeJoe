"""Build the offline US city directory, location boundaries and employer counts."""

import csv
import gzip
import io
import json
import re
import zipfile
from pathlib import Path
import duckdb
import requests
from shapely import from_wkb, STRtree
from shapely.geometry import Point

cache = Path(".cache/national")
out = Path("data/us")
cache.mkdir(parents=True, exist_ok=True)
out.mkdir(parents=True, exist_ok=True)
geo = "https://www2.census.gov/geo/"
gazetteer = geo + "docs/maps-data/data/gazetteer/2025_Gazetteer/2025_Gaz_"
cartographic = geo + "tiger/GENZ2024/shp/cb_2024_us_"
sources = {
    "cities": gazetteer + "place_national.zip",
    "subdivisions": gazetteer + "cousubs_national.zip",
    "places": cartographic + "place_500k.zip",
    "towns": cartographic + "cousub_500k.zip",
    "states": cartographic + "state_500k.zip",
    "counties": cartographic + "county_500k.zip",
    "cbp": "https://www2.census.gov/programs-surveys/cbp/datasets/2023/cbp23co.zip",
}


def archive(key):
    p = cache / (key + ".zip")
    if not p.exists():
        response = requests.get(sources[key], timeout=120)
        response.raise_for_status()
        p.write_bytes(response.content)
    return zipfile.ZipFile(p)


def rows(key, sep):
    with archive(key) as z:
        name = next(n for n in z.namelist() if n.endswith((".txt", ".csv")))
        yield from csv.DictReader(
            io.TextIOWrapper(z.open(name), encoding="utf-8-sig", errors="strict"),
            delimiter=sep,
        )


def write(key, data):
    (out / (key + ".json.gz")).write_bytes(
        gzip.compress(
            json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode(),
            mtime=0,
        )
    )


db = duckdb.connect()
db.execute("INSTALL spatial; LOAD spatial")


def shapes(key, fields):
    with archive(key) as z:
        z.extractall(cache / key)
    path = next((cache / key).glob("*.shp"))
    return db.execute(f"SELECT {fields} FROM ST_Read(?)", [str(path)]).fetchall()


counties = shapes("counties", "GEOID,NAMELSAD,STUSPS,STATE_NAME,ST_AsWKB(geom)")
geoms = [from_wkb(c[-1]) for c in counties]
tree = STRtree(geoms)
county_names = {c[0]: c[1] for c in counties}
states = {c[2]: c[3] for c in counties}
place_shapes = shapes(
    "places",
    "GEOID,NAME,STUSPS,ST_AsGeoJSON(ST_SimplifyPreserveTopology(geom,0.00015))",
)
names = {g: n for g, n, _, _ in place_shapes}
catalog = json.loads(Path("config/cities.json").read_text())
local = {(c["state"], c["name"]): c["id"] for c in catalog}
directory = []
index = {}
for typ in ("cities", "subdivisions"):
    for r in rows(typ, "|"):
        st = r["USPS"]
        if st not in states:
            continue
        name = r["NAME"].strip()
        # Towns and townships can be the principal local government outside incorporated places.
        if typ == "subdivisions" and not (
            r["FUNCSTAT"] == "A" and re.search(r" (town|township|plantation)$", name)
        ):
            continue
        g = r["GEOID"]
        name = names.get(g) or re.sub(
            r" (city|town|township|plantation|borough|CDP|village|municipality)$",
            "",
            name,
        )
        lat = float(r["INTPTLAT"])
        lon = float(r["INTPTLONG"])
        point = Point(lon, lat)
        county = (
            g[:5]
            if typ == "subdivisions"
            else next(
                (
                    counties[i][0]
                    for i in tree.query(point, predicate="intersects")
                    if counties[i][2] == st
                ),
                None,
            )
        )
        ident = local.get((st, name), "us-" + g) if typ == "cities" else "us-" + g
        # A census place and a town can have the same name but different boundaries.
        display = (
            name + " township"
            if typ == "subdivisions" and r["NAME"].endswith(" township")
            else name
        )
        directory.append(
            dict(
                id=ident,
                name=display,
                state=st,
                stateName=states[st],
                point=[lon, lat],
                county=county,
                geoid=g,
                kind="Place" if typ == "cities" else "Town or township",
            )
        )
        index[g] = ident
write("cities", directory)


def pieces(raw):
    geom = json.loads(raw)
    polys = (
        geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
    )
    for poly in polys:
        rings = [[[round(x, 5), round(y, 5)] for x, y, *_ in ring] for ring in poly]
        xs, ys = zip(*rings[0])
        yield [min(xs), min(ys), max(xs), max(ys)], rings


boundaries = {}
town_shapes = shapes(
    "towns", "GEOID,NAME,STUSPS,ST_AsGeoJSON(ST_SimplifyPreserveTopology(geom,0.00015))"
)
for g, _, st, raw in [*place_shapes, *town_shapes]:
    if g in index:
        for bbox, rings in pieces(raw):
            boundaries.setdefault(st, []).append([index[g], bbox, rings])
for st, features in boundaries.items():
    write("boundaries-" + st, features)
state_features = []
for st, raw in shapes(
    "states", "STUSPS,ST_AsGeoJSON(ST_SimplifyPreserveTopology(geom,0.0004))"
):
    if st in boundaries:
        for bbox, rings in pieces(raw):
            state_features.append([st, bbox, rings])
write("states", state_features)
activity = {}
codes = {
    "------": "total",
    "722515": "snack",
    "311811": "bakeries",
    "44----": "retail",
    "72----": "hospitality",
    "62----": "health",
}
for r in rows("cbp", ","):
    key = codes.get(r["naics"])
    if not key:
        continue
    county = r["fipstate"] + r["fipscty"]
    activity.setdefault(county, dict(name=county_names.get(county, county)))[key] = int(
        r["est"]
    )
write(
    "counties", {k: {"name": v, **activity.get(k, {})} for k, v in county_names.items()}
)
print(
    len(directory),
    "locations;",
    len(boundaries),
    "state/territory boundary indexes;",
    len(activity),
    "county business records",
)
