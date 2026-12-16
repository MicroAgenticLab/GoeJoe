"""Select GeoParquet files by STAC partition extent before DuckDB row-group pruning."""

import requests, duckdb
from concurrent.futures import ThreadPoolExecutor

CATALOG = "https://stac.overturemaps.org"


def get(url):
    r = requests.get(url, timeout=90)
    r.raise_for_status()
    return r.json()


def files(release, theme, kind, bounds):
    collection = get(f"{CATALOG}/{release}/{theme}/{kind}/collection.json")
    boxes = collection["extent"]["spatial"]["bbox"][1:]
    links = [link["href"] for link in collection["links"] if link["rel"] == "item"]

    def intersects(box):
        return (
            box[0] <= bounds[2]
            and box[2] >= bounds[0]
            and box[1] <= bounds[3]
            and box[3] >= bounds[1]
        )

    selected = [
        url
        for i, url in enumerate(links)
        if len(links) != len(boxes) or intersects(boxes[i])
    ]
    with ThreadPoolExecutor(max_workers=8) as pool:
        return [
            item["assets"]["aws"]["href"]
            for item in pool.map(get, selected)
            if intersects(item["bbox"])
        ]


def connect():
    db = duckdb.connect(config={"threads": 4})
    for ext in ["spatial", "httpfs"]:
        db.execute(f"INSTALL {ext}; LOAD {ext}")
    db.execute("SET geometry_always_xy=true")
    return db


def scan(db, release, theme, kind, bounds, fields, select, extra="TRUE"):
    urls = files(release, theme, kind, bounds)
    if not urls:
        return []
    schema = dict(
        (r[0], r[1])
        for r in db.execute("describe select * from read_parquet(?)", [urls]).fetchall()
    )
    missing = set(fields.split()) - schema.keys()
    if missing:
        raise ValueError(f"{kind} missing {missing}")
    print(kind, len(urls), "partitions", flush=True)
    return db.execute(
        f"SELECT {select} FROM read_parquet(?) WHERE bbox.xmax>=? AND bbox.ymax>=? AND bbox.xmin<=? AND bbox.ymin<=? AND {extra}",
        [urls, *bounds],
    ).fetchall()
