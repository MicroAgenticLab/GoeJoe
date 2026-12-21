"""Index building-interior candidate points using the pinned city model inputs."""

import gzip
import hashlib
import json
import math
from pathlib import Path

import h3
from source import connect
from shapely.geometry import Point, shape
from shapely.strtree import STRtree

models = json.loads(Path("config/building-models.json").read_text())
settings = json.loads(Path("config/building-display.json").read_text())
city_config = {c["id"]: c for c in json.loads(Path("config/cities.json").read_text())}
categories = json.loads(Path("data/us/areas/manifest.json").read_text())["categories"]
out = Path("data/site-anchors")
out.mkdir(exist_ok=True)
manifest = {}
db = connect()
for city, model in models.items():
    release = city_config[city]["release"]
    assert model["release"] == release
    for kind in ("building", "building_part", "place"):
        path = Path(".cache/city-models") / f"{release}-{kind}.parquet"
        db.execute(
            f"CREATE OR REPLACE VIEW {kind} AS SELECT * FROM read_parquet('{path}')"
        )
    # Use the original locality polygon, as in the citywide market-area extraction.
    shp = next(Path(".cache/national/places").glob("*.shp"))
    cities = json.loads(gzip.decompress(Path("data/us/cities.json.gz").read_bytes()))
    geoid = next(c["geoid"] for c in cities if c["id"] == city)
    db.execute(
        """CREATE OR REPLACE TEMP TABLE boundary AS SELECT ST_Transform(geom,'EPSG:4269','OGC:CRS84',always_xy:=true) AS geom,
        ST_Buffer(ST_Transform(geom,'EPSG:4326','EPSG:32614',always_xy:=true),5000) AS belt
        FROM st_read(?) WHERE GEOID=?""",
        [str(shp), geoid],
    )
    db.execute(
        """CREATE OR REPLACE TEMP TABLE premises AS SELECT b.id,b.name AS building_name,CASE WHEN count(DISTINCT lower(trim(p.address)))=1 THEN min(p.address) END AS address,min(p.name) AS landmark,b.geom,b.height,b.num_floors,b.min_height,b.min_floor,
        list_distinct(flatten(list(list_concat(p.tags,[p.category,p.basic])))) AS tags
        FROM building b JOIN place p ON ST_Contains(b.geom,p.geom)
        WHERE ST_IsValid(b.geom) AND ST_Intersects(b.geom,ST_MakeEnvelope(?,?,?,?))
        AND coalesce(b.subtype,'commercial') IN ('commercial','industrial','mixed_use')
        AND coalesce(b.kind,'commercial') NOT IN ('house','apartments','residential','garage','parking','shed','warehouse')
        GROUP BY ALL""",
        model["bounds"],
    )
    rows = db.execute(
        """WITH shapes AS (
        SELECT b.id,b.tags,b.building_name,b.address,b.landmark,coalesce(p.geom,b.geom) AS geom,b.geom AS parent,
            CASE WHEN p.id IS NULL THEN b.min_height ELSE p.min_height END AS mh,
            CASE WHEN p.id IS NULL THEN b.min_floor ELSE p.min_floor END AS mf,
            CASE WHEN p.id IS NULL THEN b.height ELSE p.height END AS h,
            CASE WHEN p.id IS NULL THEN b.num_floors ELSE p.num_floors END AS floors
        FROM premises b LEFT JOIN building_part p ON b.id=p.parent AND ST_IsValid(p.geom)),
        anchors AS (SELECT *,ST_PointOnSurface(geom) AS pt FROM shapes)
        SELECT id,ST_X(pt),ST_Y(pt),greatest(0,coalesce(mh,mf*?,0)) +
            CASE WHEN h>0 THEN h WHEN floors>0 THEN floors*? ELSE ? END,
            tags,ST_Covers(boundary.geom,pt),building_name,address,landmark
        FROM anchors,boundary WHERE ST_Contains(parent,pt) AND ST_Contains(anchors.geom,pt)
        AND ST_Covers(belt,ST_Transform(pt,'EPSG:4326','EPSG:32614',always_xy:=true))
        ORDER BY ST_Area(anchors.geom) DESC,id,ST_X(pt),ST_Y(pt)""",
        [
            settings["floorMeters"],
            settings["floorMeters"],
            settings["illustrativeMeters"],
        ],
    ).fetchall()
    grids = {"municipal": {}, "outskirts": {}, "study": {}}
    anchors = []
    w, s, e, n = city_config[city]["bounds"]
    food = {"coffee_shop", "bakery", "restaurant", "cafe"}
    info = {}
    labels_file = city_config[city].get("labels")
    neighborhoods = (
        json.loads((Path("public") / labels_file.lstrip("/")).read_text())["features"]
        if labels_file
        else []
    )
    neighborhood_index = STRtree([shape(f["geometry"]) for f in neighborhoods])
    for ident, x, y, roof, tags, municipal, name, address, landmark in rows:
        tags = set(tags)
        compatible = [k for k in categories if k in tags or (k in food and tags & food)]
        if not compatible:
            continue
        buckets = [
            grids["municipal" if municipal else "outskirts"].setdefault(
                f"{math.floor(x * 40)},{math.floor(y * 40)}", {}
            )
        ]
        if w <= x <= e and s <= y <= n:
            buckets.append(grids["study"].setdefault(h3.latlng_to_cell(y, x, 8), {}))
        index = len(anchors)
        for bucket in buckets:
            for k in compatible:
                bucket.setdefault(k, index)
        if any(index in b.values() for b in buckets):
            anchors.append([x, y, round(roof, 2), ident])
            matches = neighborhood_index.query(Point(x, y), predicate="within")
            neighborhood = (
                neighborhoods[int(min(matches))]["properties"]["name"]
                if len(matches)
                else None
            )
            location = name or address or ("Near " + landmark if landmark else None)
            label = " · ".join(v for v in [neighborhood, location] if v)
            info[ident] = dict(name=label or None, address=address, nearby={})
    db.execute(
        """CREATE OR REPLACE TEMP TABLE selected AS SELECT
        unnest(?) AS id, ST_Transform(ST_Point(unnest(?),unnest(?)), 'EPSG:4326','EPSG:32614',always_xy:=true) AS pt""",
        [[a[i] for a in anchors] for i in (3, 0, 1)],
    )
    db.execute(
        """CREATE OR REPLACE TEMP TABLE shops AS SELECT id,name,
        list_intersect(list_concat(tags,[category,basic]),?) AS types,
        ST_Transform(geom,'EPSG:4326','EPSG:32614',always_xy:=true) AS pt FROM place""",
        [categories],
    )
    nearby = db.execute("""WITH matches AS (SELECT a.id, p.id AS place_id,p.name,unnest(p.types) AS category,
        round(ST_Distance(a.pt,p.pt))::INTEGER AS meters
        FROM selected a JOIN shops p ON ST_DWithin(a.pt,p.pt,1000))
        SELECT id,category,name,meters FROM matches QUALIFY
        row_number() OVER (PARTITION BY id,category ORDER BY meters,place_id)<=3
        ORDER BY id,category,meters,place_id""").fetchall()
    for ident, category, name, meters in nearby:
        info[ident]["nearby"].setdefault(category, []).append([name, meters])
    blob = gzip.compress(
        json.dumps(
            dict(anchors=anchors, info=info, **grids), separators=(",", ":")
        ).encode(),
        mtime=0,
    )
    name = f"{city}.{hashlib.sha256(blob).hexdigest()[:12]}.json.gz"
    (out / name).write_bytes(blob)
    manifest[city] = {
        "file": name,
        "release": release,
        "buildingsRevision": model["revision"],
    }
    print(city, len(anchors), len(grids["study"]), flush=True)
(out / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
