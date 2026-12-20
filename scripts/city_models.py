"""Build viewport-addressed Overture building tiles for published regional cities."""

import gzip
import hashlib
import json
import math
from pathlib import Path
from source import connect, files

root = Path("public/city-models")
cache = Path(".cache/city-models")
cache.mkdir(parents=True, exist_ok=True)
root.mkdir(exist_ok=True)
cities = [
    c
    for c in json.loads(Path("config/cities.json").read_text())
    if (Path("public/data") / c["directory"] / "manifest.json").exists()
]
db = connect()
db.execute("SET memory_limit='2GB'")
release = cities[0]["release"]
# Use the same published administrative polygons and 5 km geographic extension.
geometries = json.loads(
    gzip.decompress(Path("data/us/boundaries-TX.json.gz").read_bytes())
)
bounds_by_city = {}
for city in cities:
    rings = [r for i, _, r in geometries if i == city["id"]]
    geom = json.dumps(dict(type="MultiPolygon", coordinates=rings))
    db.execute(
        "CREATE OR REPLACE TEMP TABLE extent AS SELECT ST_Transform(ST_Buffer(ST_Transform(ST_GeomFromGeoJSON(?),'EPSG:4326','EPSG:32614',always_xy:=true),5000),'EPSG:32614','EPSG:4326',always_xy:=true) AS geom",
        [geom],
    )
    bounds_by_city[city["id"]] = db.execute(
        "select ST_XMin(geom),ST_YMin(geom),ST_XMax(geom),ST_YMax(geom) from extent"
    ).fetchone()
bounds = [
    f(b[i] for b in bounds_by_city.values()) for i, f in enumerate([min, min, max, max])
]
w, s, e, n = bounds
for kind in ["building", "building_part", "place"]:
    theme = "places" if kind == "place" else "buildings"
    filename = cache / (release + "-" + kind + ".parquet")
    if not filename.exists():
        urls = files(release, theme, kind, bounds)
        common = "id,names.primary AS name,geometry AS geom"
        if kind == "place":
            fields = (
                common
                + ",taxonomy.primary AS category,basic_category AS basic,taxonomy.hierarchy AS tags,addresses[1].freeform AS address"
            )
            include = "coalesce(operating_status,'') NOT LIKE '%closed%'"
        else:
            fields = (
                common
                + ",height,min_height,num_floors,min_floor,"
                + (
                    "class AS kind,subtype,id AS parent"
                    if kind == "building"
                    else "NULL::VARCHAR AS kind,NULL::VARCHAR AS subtype,building_id AS parent"
                )
            )
            include = "NOT coalesce(is_underground,false)"
        print("Extracting", kind, flush=True)
        db.execute(
            f"COPY (SELECT {fields} FROM read_parquet(?) WHERE bbox.xmax>=? AND bbox.ymax>=? AND bbox.xmin<=? AND bbox.ymin<=? AND {include}) TO '{filename}.tmp' (FORMAT PARQUET)",
            [urls, w, s, e, n],
        )
        Path(str(filename) + ".tmp").replace(filename)
    db.execute(f"CREATE VIEW {kind} AS SELECT * FROM read_parquet('{filename}')")

assumptions = json.loads(Path("config/building-display.json").read_text())
floor = assumptions["floorMeters"]
illustration = assumptions["illustrativeMeters"]
catalog = {}
for city in cities:
    ident = city["id"]
    w, s, e, n = bounds_by_city[ident]
    print("Normalizing", ident, flush=True)
    db.execute(
        "CREATE OR REPLACE TEMP TABLE parents AS SELECT * FROM building WHERE ST_Intersects(geom,ST_MakeEnvelope(?,?,?,?)) AND ST_IsValid(geom)",
        [w, s, e, n],
    )
    db.execute(
        "CREATE OR REPLACE TEMP TABLE parts AS SELECT b.* FROM building_part b SEMI JOIN parents p ON b.parent=p.id WHERE ST_IsValid(b.geom) AND NOT ST_IsEmpty(b.geom)"
    )
    db.execute("""CREATE OR REPLACE TEMP TABLE occupants AS SELECT b.id,
        to_json(list(struct_pack(id:=p.id,name:=p.name,category:=p.category) ORDER BY p.id)) AS occupants,
        '|'||array_to_string(list_distinct(flatten(list(list_concat(p.tags,[p.category,p.basic])))),'|')||'|' AS tags,
        min(p.address) AS address FROM parents b JOIN place p ON ST_Covers(b.geom,p.geom) GROUP BY b.id""")
    candidates = json.loads(
        gzip.decompress(
            (Path("data") / ident / "discovery-buildings.json.gz").read_bytes()
        )
    )["buildings"]
    db.execute(
        "CREATE OR REPLACE TEMP TABLE candidates AS SELECT unnest(?) AS id",
        [[b["id"] for b in candidates]],
    )
    db.execute(f"""CREATE OR REPLACE TEMP TABLE mesh AS
    WITH shapes AS (SELECT * FROM parents p ANTI JOIN parts s ON p.id=s.parent UNION ALL SELECT * FROM parts),
    levels AS (SELECT *,greatest(0,coalesce(min_height,min_floor*{floor},0)) AS base_m,
       CASE WHEN height>0 THEN height WHEN num_floors>0 THEN num_floors*{floor} ELSE {illustration} END AS span_m,
       CASE WHEN height>0 THEN 'mapped' WHEN num_floors>0 THEN 'estimated' ELSE 'illustrative' END AS method FROM shapes)
    SELECT s.id,s.parent,coalesce(p.name,o.address) AS label,p.kind,p.subtype,s.num_floors AS floors,
      s.base_m,s.span_m,s.base_m+s.span_m AS top_m,s.method,
      round(ST_Area_Spheroid(p.geom))::INTEGER AS sqm,
      round(ST_X(ST_PointOnSurface(p.geom)),6) AS x,round(ST_Y(ST_PointOnSurface(p.geom)),6) AS y,
      o.occupants,o.tags,(c.id IS NOT NULL)::INTEGER AS screened,
      ST_Transform(s.geom,'EPSG:4326','EPSG:3857',always_xy:=true) AS geom
      FROM levels s JOIN parents p ON p.id=s.parent LEFT JOIN occupants o ON o.id=s.parent LEFT JOIN candidates c ON c.id=s.parent""")
    # Expand only feature bounds crossing a tile seam. Materialize tile keys
    # once so clipping never scans all metropolitan geometries per tile.
    origin = 20037508.342789244
    span = 2 * origin / (2**14)
    db.execute(f"""CREATE OR REPLACE TEMP TABLE keyed AS SELECT tx,ty,m.* FROM mesh m,
      range(floor((ST_XMin(geom)+{origin})/{span})::BIGINT,floor((ST_XMax(geom)+{origin})/{span})::BIGINT+1) x(tx),
      range(floor(({origin}-ST_YMax(geom))/{span})::BIGINT,floor(({origin}-ST_YMin(geom))/{span})::BIGINT+1) y(ty)
      ORDER BY tx,ty,id""")
    z = 14

    def col(lng):
        return math.floor((lng + 180) / 360 * 2**z)

    def row(lat):
        return math.floor(
            (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2**z
        )

    dest = cache / (ident + "-tiles")
    dest.mkdir(exist_ok=True)
    digest = hashlib.sha256()
    tilecount = 0
    for x in range(col(w), col(e) + 1):
        for y in range(row(n), row(s) + 1):
            t = (
                db.execute(f"""SELECT ST_AsMVT(t,'structures',4096,'geom') FROM (
              SELECT * EXCLUDE(geom,tx,ty), ST_AsMVTGeom(geom,ST_Extent(ST_TileEnvelope({z},{x},{y})),4096,8,true) AS geom
              FROM keyed WHERE tx={x} AND ty={y} ORDER BY id) AS t WHERE geom IS NOT NULL""").fetchone()[
                    0
                ]
                or b""
            )
            digest.update(t)
            tile = dest / str(x)
            tile.mkdir(exist_ok=True)
            (tile / (str(y) + ".pbf")).write_bytes(gzip.compress(t, mtime=0))
            tilecount += 1
    revision = digest.hexdigest()[:12]
    path = root / ident / revision
    path.parent.mkdir(exist_ok=True)
    if not path.exists():
        dest.rename(path)
    catalog[ident] = dict(
        revision=revision,
        bounds=[w, s, e, n],
        release=release,
        tiles=tilecount,
        parents=db.execute("select count(*) from parents").fetchone()[0],
        parts=db.execute("select count(*) from parts").fetchone()[0],
        heights=dict(
            db.execute("select method,count(*) from mesh group by method").fetchall()
        ),
    )
    print(catalog[ident], flush=True)
tmp = Path("config/building-models.tmp")
tmp.write_text(json.dumps(catalog, indent=2) + "\n")
tmp.replace("config/building-models.json")
