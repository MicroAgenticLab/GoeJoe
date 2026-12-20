"""Group the same pinned places and Census polygons used for the city profiles."""

import argparse
import gzip
import hashlib
import json
import tempfile
from pathlib import Path

from source import connect

root = Path("data/us")
cache = Path(".cache/national")


def read(name):
    return json.loads(gzip.decompress((root / (name + ".json.gz")).read_bytes()))


args = argparse.ArgumentParser()
args.add_argument(
    "--outskirts",
    action="store_true",
    help="Publish the separate five-kilometer exterior band",
)
fringe = args.parse_args().outskirts
profiles = read("place-markets")
release = profiles["release"]
categories = profiles["categories"]
cities = read("cities")
files = sorted(cache.glob(f"market-{release}-*.parquet"))
if not files:
    raise SystemExit(
        "Prepare the pinned national partitions with scripts/us_place_markets.py"
    )
db = connect()
db.execute("SET memory_limit='2GB'")
db.execute("SET preserve_insertion_order=false")
db.execute("CREATE TABLE regions(geoid VARCHAR, geom GEOMETRY)")
for folder in ("places", "towns"):
    db.execute(
        "INSERT INTO regions SELECT GEOID,geom FROM st_read(?)",
        [str(next((cache / folder).glob("*.shp")))],
    )
by_geoid = {c["geoid"]: c for c in cities}
db.execute("CREATE TABLE directory AS SELECT unnest(?) AS geoid", [list(by_geoid)])
db.execute("DELETE FROM regions WHERE geoid NOT IN (SELECT geoid FROM directory)")
# Grid keys are integer multiples of 1/40 degree. Only records inside the
# original locality polygon contribute, including when a cell straddles its edge.
expr = ",".join(
    f"count_if(category='{k}' OR basic='{k}' OR list_contains(tags,'{k}'))"
    for k in categories
)
db.execute(
    "CREATE TABLE parts(geoid VARCHAR,i INTEGER,j INTEGER,sx DOUBLE,sy DOUBLE,n INTEGER,"
    + ",".join(f"{k} INTEGER" for k in categories)
    + ")"
)
if fringe:
    # Buffer in a local metric CRS. Use the original polygon for the interior exclusion,
    # matching the municipal extraction exactly.
    zones = {}
    for c in cities:
        lng, lat = c["point"]
        epsg = 32600 + max(1, min(60, int((lng + 180) // 6) + 1))
        zones.setdefault(epsg, []).append(c["geoid"])
    for zone, ids in sorted(zones.items()):
        crs = f"EPSG:{zone}"
        db.execute(
            "CREATE OR REPLACE TEMP TABLE local AS SELECT geoid, geom AS original, ST_Transform(geom,'EPSG:4326',?,always_xy:=true) AS geom FROM regions WHERE geoid IN (SELECT unnest(?))",
            [crs, ids],
        )
        db.execute(
            "CREATE OR REPLACE TEMP TABLE belts AS SELECT geoid,original,ST_Buffer(geom,5000) AS belt FROM local"
        )
        limits = db.execute(
            "SELECT min(ST_XMin(geom)),min(ST_YMin(geom)),max(ST_XMax(geom)),max(ST_YMax(geom)) FROM regions WHERE geoid IN (SELECT unnest(?))",
            [ids],
        ).fetchone()
        if limits[0] is None:
            continue
        w, s, e, n = limits
        for part in files:
            db.execute(
                f"""INSERT INTO parts SELECT geoid,floor(x*40),floor(y*40),sum(x),sum(y),count(*),{expr}
              FROM belts JOIN (
                SELECT *,ST_Transform(ST_Point(x,y),'EPSG:4326',?,always_xy:=true) AS projected
                FROM read_parquet(?) WHERE (x BETWEEN ? AND ? OR x+360 BETWEEN ? AND ? OR x-360 BETWEEN ? AND ?) AND y BETWEEN ? AND ?
              ) AS places ON ST_Covers(belt,projected) WHERE NOT ST_Covers(original,ST_Point(x,y)) GROUP BY 1,2,3""",
                [
                    crs,
                    str(part),
                    w - 0.25,
                    e + 0.25,
                    w - 0.25,
                    e + 0.25,
                    w - 0.25,
                    e + 0.25,
                    s - 0.06,
                    n + 0.06,
                ],
            )
        print("Grouped outskirts zone", zone, flush=True)
for index, part in enumerate([] if fringe else files):
    db.execute(
        f"""INSERT INTO parts SELECT geoid,floor(x*40),floor(y*40),sum(x),sum(y),count(*),{expr}
        FROM regions JOIN read_parquet(?) ON ST_Covers(geom,ST_Point(x,y)) GROUP BY 1,2,3""",
        [str(part)],
    )
    print("Grouped partition", index + 1, "of", len(files), flush=True)
out = root / ("outskirts" if fringe else "areas")
out.mkdir(exist_ok=True)
with tempfile.TemporaryDirectory(dir=out) as tmp:
    stage = Path(tmp)
    manifest = dict(
        release=release,
        boundary="2024 Census localities",
        gridDegrees=0.025,
        categories=categories,
        exteriorKm=5 if fringe else 0,
        states={},
    )
    for state in sorted({c["state"] for c in cities}):
        ids = [c["geoid"] for c in cities if c["state"] == state]
        areas = {
            by_geoid[g]["id"]: []
            for g in ids
            if by_geoid[g]["id"] in profiles["markets"]
        }
        rows = db.execute(
            "SELECT geoid,i,j,sum(sx)/sum(n),sum(sy)/sum(n),sum(n),"
            + ",".join(f"sum({k})" for k in categories)
            + " FROM parts WHERE geoid IN (SELECT unnest(?)) GROUP BY 1,2,3 ORDER BY 1,2,3",
            [ids],
        ).fetchall()
        for geoid, i, j, x, y, n, *counts in rows:
            areas[by_geoid[geoid]["id"]].append(
                [i, j, round(x, 6), round(y, 6), int(n), *[int(k or 0) for k in counts]]
            )
        for ident, cells in areas.items():
            profile = profiles["markets"][ident]
            totals = [sum(c[i] for c in cells) for i in range(4, 5 + len(categories))]
            if not fringe and totals != [profile[0], *profile[2:]]:
                raise ValueError(f"Grid and city counts differ for {ident}")
        blob = gzip.compress(json.dumps(areas, separators=(",", ":")).encode(), mtime=0)
        filename = f"{state}.{hashlib.sha256(blob).hexdigest()[:12]}.json.gz"
        (stage / filename).write_bytes(blob)
        manifest["states"][state] = filename
    for path in stage.glob("*.gz"):
        path.replace(out / path.name)
    (stage / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    (stage / "manifest.json").replace(out / "manifest.json")
print("Published validated city market areas", flush=True)
