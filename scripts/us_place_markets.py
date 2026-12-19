"""Count pinned Overture establishments inside each published US locality polygon."""

import gzip
import json
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from source import connect, get, CATALOG
import hashlib

release = "2026-11-18.0"
cache = Path(".cache/national")
out = Path("data/us")
cache.mkdir(parents=True, exist_ok=True)
directory = {
    c["geoid"]: c["id"]
    for c in json.loads(gzip.decompress((out / "cities.json.gz").read_bytes()))
}
rectangles = [
    (-125, 24, -66, 50),
    (-180, 50, -129, 72),
    (-161, 18, -154, 23),
    (-68, 17, -65, 19),
    (172, 50, 180, 56),
]


def intersects(a, b):
    return a[0] <= b[2] and a[2] >= b[0] and a[1] <= b[3] and a[3] >= b[1]


collection = get(f"{CATALOG}/{release}/places/place/collection.json")
urls = [v["href"] for v in collection["links"] if v["rel"] == "item"]
boxes = collection["extent"]["spatial"]["bbox"][1:]
if len(boxes) != len(urls):
    raise ValueError("STAC partition index mismatch")
items = [u for u, b in zip(urls, boxes) if any(intersects(b, r) for r in rectangles)]
fields = [
    "coffee_shop",
    "bakery",
    "restaurant",
    "grocery_store",
    "barber",
    "beauty_salon",
    "gym",
    "pharmacy",
    "dental_clinic",
    "automotive_repair",
    "pet_store",
    "clothing_store",
    "hotel",
    "child_care_and_day_care",
    "veterinarian",
]
db = connect()
db.execute("SET memory_limit='2GB'")
db.execute("SET threads=4")
db.execute("SET preserve_insertion_order=false")
bounds = " OR ".join(
    f"(bbox.xmin BETWEEN {w} AND {e} AND bbox.ymin BETWEEN {s} AND {n})"
    for w, s, e, n in rectangles
)
partitions = []
for i, item in enumerate(items):
    url = get(item)["assets"]["aws"]["href"]
    key = hashlib.sha256(url.encode()).hexdigest()[:16]
    part = cache / f"market-{release}-{key}.parquet"
    if not part.exists():
        temp = part.with_suffix(".tmp")
        db.execute(
            f"""COPY (SELECT id,bbox.xmin::DOUBLE AS x,bbox.ymin::DOUBLE AS y,taxonomy.primary AS category,basic_category AS basic,taxonomy.hierarchy AS tags FROM read_parquet(?) WHERE ({bounds}) AND coalesce(operating_status,'') NOT LIKE '%closed%') TO '{temp}' (FORMAT PARQUET)""",
            [url],
        )
        temp.replace(part)
    partitions.append(str(part))
    print("Prepared Overture partition", i + 1, "of", len(items), flush=True)
db.execute("CREATE TABLE regions(geoid VARCHAR, geom GEOMETRY)")
db.execute("CREATE TABLE ids AS SELECT unnest(?) AS id", [list(directory)])
for folder in ("places", "towns"):
    path = next((cache / folder).glob("*.shp"))
    db.execute(
        "INSERT INTO regions SELECT GEOID,geom FROM st_read(?) JOIN ids ON GEOID=ids.id",
        [str(path)],
    )
db.execute(
    "CREATE TABLE totals(geoid VARCHAR,total BIGINT,classified BIGINT,"
    + ",".join(f"{k} BIGINT" for k in fields)
    + ")"
)
expr = ",".join(
    f"count_if(category='{k}' OR basic='{k}' OR list_contains(tags,'{k}'))"
    for k in fields
)
for i, part in enumerate(partitions):
    db.execute(
        f"""INSERT INTO totals SELECT geoid,count(*),count(category),{expr} FROM regions JOIN read_parquet(?) ON ST_Covers(geom,ST_Point(x,y)) GROUP BY geoid""",
        [part],
    )
    print("Joined city boundaries", i + 1, "of", len(items), flush=True)
rows = db.execute(
    "SELECT geoid,sum(total),sum(classified),"
    + ",".join(f"sum({k})" for k in fields)
    + " FROM totals GROUP BY geoid"
).fetchall()
geoids = db.execute("SELECT geoid FROM regions").fetchall()
markets = {directory[g]: [0] * (len(fields) + 2) for (g,) in geoids}
for g, *values in rows:
    markets[directory[g]] = [int(n or 0) for n in values]
output = out / "place-markets.json.gz"
temp = output.with_suffix(".tmp")
temp.write_bytes(
    gzip.compress(
        json.dumps(
            dict(release=release, categories=fields, markets=markets),
            separators=(",", ":"),
        ).encode(),
        mtime=0,
    )
)
temp.replace(output)
print("Published", len(markets), "city market profiles", flush=True)
