"""Build a versioned release directory and publish its manifest last."""

import argparse, collections, datetime, gzip, hashlib, json, math, tempfile
from pathlib import Path
import h3
from shapely import from_wkb, set_precision, to_geojson, make_valid
from shapely.geometry import box, shape
from shapely.ops import unary_union
from source import scan, connect, get, CATALOG
from validate_data import validate
from normalize_places import normalize

catalog = {c["id"]: c for c in json.loads(Path("config/cities.json").read_text())}
parser = argparse.ArgumentParser()
parser.add_argument("--city-id", choices=catalog, default="austin")
parser.add_argument(
    "--city", help="Override the display name for a separate extraction"
)
parser.add_argument("--bounds", type=float, nargs=4)
parser.add_argument(
    "--boundary",
    type=Path,
    help="Optional GeoJSON Polygon or MultiPolygon geometry or feature",
)
parser.add_argument("--buffer-km", type=float)
parser.add_argument("--release", help="Pinned release or latest")
parser.add_argument("--output", type=Path)
args = parser.parse_args()
region = catalog[args.city_id]
args.city = args.city or region["name"]
args.bounds = args.bounds or region["bounds"]
args.release = args.release or region["release"]
args.output = args.output or Path("public/data") / region["directory"]
buffer_km = region["bufferKm"] if args.buffer_km is None else args.buffer_km
if buffer_km < 8.05:
    parser.error("The buffer must cover the 5-mile analysis radius")
boundary = None
if args.boundary:
    document = json.loads(args.boundary.read_text())
    boundary = shape(document.get("geometry", document))
    if (
        boundary.geom_type not in ("Polygon", "MultiPolygon")
        or not boundary.is_valid
        or boundary.is_empty
    ):
        parser.error("Invalid administrative boundary")
    args.bounds = list(boundary.bounds)
release = (
    get(f"{CATALOG}/catalog.json")["latest"]
    if args.release == "latest"
    else args.release
)
w, s, e, n = args.bounds
if not (-179 < w < e < 179 and -80 < s < n < 80):
    raise ValueError("Invalid study extent")
dx = buffer_km / (110 * math.cos(math.radians(max(abs(s), abs(n)) + 0.1)))
dy = buffer_km / 110
bounds = [w - dx, s - dy, e + dx, n + dy]
study = box(w, s, e, n)
display = box(w - 0.027, s - 0.024, e + 0.027, n + 0.024)
db = connect()
args.output.mkdir(parents=True, exist_ok=True)
staging = tempfile.TemporaryDirectory(dir=args.output)
stage = Path(staging.name)
assets = {}


def write(name, value):
    raw = json.dumps(value, separators=(",", ":"), allow_nan=False).encode()
    blob = gzip.compress(raw, mtime=0)
    filename = name + "." + hashlib.sha256(blob).hexdigest()[:12] + ".json.gz"
    (stage / filename).write_bytes(blob)
    assets[name] = filename


def read(theme, kind, fields, select, extra="TRUE", extent=bounds):
    return scan(db, release, theme, kind, extent, fields, select, extra)


def feature(geom, **props):
    return {
        "type": "Feature",
        "geometry": json.loads(to_geojson(set_precision(geom, 0.00001))),
        "properties": props,
    }


def fc(features):
    return {"type": "FeatureCollection", "features": features}


rows = read(
    "places",
    "place",
    "id geometry taxonomy basic_category addresses names sources operating_status confidence websites socials phones",
    "id,ST_X(geometry),ST_Y(geometry),names.primary,taxonomy.primary,basic_category,taxonomy.hierarchy,taxonomy.alternates,addresses[1],phones[1],websites[1],socials,confidence,operating_status,sources",
)
places, missing, duplicates, rejected = normalize(rows)
write("places", sorted(places.values(), key=lambda p: p["id"]))
cats = collections.Counter(
    p.get("category") for p in places.values() if p.get("category")
)
write("categories", cats)
print("places", len(places), "categories", cats.most_common(12), flush=True)
agg = collections.defaultdict(lambda: [0, 0, 0])
footprints = []
buildings = read(
    "buildings",
    "building",
    "geometry id",
    "ST_AsWKB(geometry),ST_Area_Spheroid(geometry)",
)
for raw, area in buildings:
    geom = from_wkb(raw)
    pt = geom.representative_point()
    cell = h3.latlng_to_cell(pt.y, pt.x, 10)
    agg[cell][0] += 1
    agg[cell][1] += area
    if display.contains(pt):
        footprints.append(feature(geom.simplify(0.000025)))
write("buildings", fc(footprints))
roads = []
major = []
roadrows = read(
    "transportation",
    "segment",
    "geometry class names subtype",
    "ST_AsWKB(geometry),class,names.primary",
    "subtype='road' AND class NOT IN ('footway','path','steps','cycleway','bridleway','pedestrian')",
)
for raw, kind, name in roadrows:
    geom = from_wkb(raw)
    line = list(geom.coords)
    for a, b in zip(line, line[1:]):
        y = (a[1] + b[1]) / 2
        km = 111.195 * math.hypot(
            (b[0] - a[0]) * math.cos(math.radians(y)), b[1] - a[1]
        )
        agg[h3.latlng_to_cell(y, (a[0] + b[0]) / 2, 10)][2] += km
        if kind in ("primary", "motorway", "trunk"):
            major.append(
                [*[round(v, 6) for v in a[:2]], *[round(v, 6) for v in b[:2]], name]
            )
    if geom.intersects(box(*bounds)):
        roads.append(feature(geom.simplify(0.00003), kind=kind, name=name))
write("roads", fc(roads))
write("major", major)
write(
    "infrastructure",
    [
        [*reversed(h3.cell_to_latlng(cell)), v[0], round(v[1]), round(v[2], 3)]
        for cell, v in sorted(agg.items())
    ],
)
context = []
excluded = []
areas = []
for theme, kind, condition in [
    ("base", "water", "TRUE"),
    (
        "base",
        "land_use",
        "class IN ('park','cemetery','golf_course','forest','recreation_ground','nature_reserve','military','airport')",
    ),
    (
        "divisions",
        "division_area",
        "subtype IN ('neighborhood','locality','microhood') AND is_land",
    ),
]:
    context_clip = display if theme == "divisions" else box(*bounds)
    for raw, name, tag in read(
        theme,
        kind,
        "geometry names",
        "ST_AsWKB(geometry),names.primary,"
        + ("subtype" if theme == "divisions" else "class"),
        condition,
        context_clip.bounds,
    ):
        geom = make_valid(from_wkb(raw)).intersection(context_clip)
        if geom.geom_type not in ("Polygon", "MultiPolygon") or geom.is_empty:
            continue
        if theme == "divisions":
            if name:
                areas.append(feature(geom.simplify(0.00008), name=name, kind=tag))
        else:
            context.append(feature(geom.simplify(0.00004), name=name, kind=kind))
            excluded.append(geom)
write("context", fc(context))
write("boundaries", fc(areas))
if boundary is not None:
    excluded.append(study.difference(boundary))
    write("administrative", feature(boundary, name=args.city))
mask = unary_union(excluded)
write("exclusions", feature(mask))
addressrows = read(
    "addresses",
    "address",
    "id geometry number street unit postcode sources",
    "id,ST_X(geometry),ST_Y(geometry),number,street,unit,postcode,list_transform(sources,lambda src:src.dataset)",
    "number IS NOT NULL AND street IS NOT NULL",
    args.bounds,
)
addresses = [
    [
        ident,
        round(x, 6),
        round(y, 6),
        " ".join(filter(None, [number, street, unit])),
        postcode,
        sorted(set(source or [])),
    ]
    for ident, x, y, number, street, unit, postcode, source in addressrows
    if math.isfinite(x + y)
]
write("addresses", addresses)
counts = {
    "addresses": len(addresses),
    "places": len(places),
    "buildings": len(buildings),
    "roadSegments": len(roadrows),
    "categories": len(cats),
}
if not all(counts.values()):
    raise ValueError("Empty required layer")
manifest = dict(
    city=args.city,
    release=release,
    extracted=datetime.datetime.now(datetime.timezone.utc).date().isoformat(),
    bounds=args.bounds,
    bufferKm=buffer_km,
    counts=counts,
    missing=missing,
    duplicates=duplicates,
    rejected=rejected,
    assets=assets,
)
(stage / "manifest.json").write_text(json.dumps(manifest, indent=2))
validate(stage)
for filename in assets.values():
    (stage / filename).replace(args.output / filename)
(stage / "manifest.json").replace(args.output / "manifest.json")
staging.cleanup()
print(counts, flush=True)
