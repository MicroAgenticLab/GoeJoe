"""Preserve original geometries and affirmative commercial-use evidence for Market DNA."""

import gzip
import json
from pathlib import Path
from shapely import STRtree, from_wkb
from shapely.geometry import Point, box, mapping, shape
from shapely.prepared import prep
from pyproj import Geod
from structure_screen import candidate_point, food_evidence
from source import connect, scan

profile = json.loads(Path("config/discovery-structures.json").read_text())
geod = Geod(ellps="WGS84")
db = connect()
for city in json.loads(Path("config/cities.json").read_text()):
    root = Path("public/data") / city["directory"]
    if not (root / "manifest.json").exists():
        continue
    meta = json.loads((root / "manifest.json").read_text())

    def asset(name):
        return json.loads(gzip.decompress((root / meta["assets"][name]).read_bytes()))

    study = box(*meta["bounds"])
    mask = prep(shape(asset("exclusions")["geometry"]))
    places = [
        p
        for p in asset("places")
        if not "closed" in (p.get("status") or "")
        and study.covers(Point(p["x"], p["y"]))
    ]
    tree = STRtree([Point(p["x"], p["y"]) for p in places])
    addresses = asset("addresses")
    address_index = STRtree([Point(a[1], a[2]) for a in addresses])
    buildings = scan(
        db,
        meta["release"],
        "buildings",
        "building",
        meta["bounds"],
        "id geometry subtype class num_floors is_underground",
        "id,ST_AsWKB(geometry),subtype,class,num_floors",
        "coalesce(is_underground,false)=false",
    )
    records = {}
    for id, raw, subtype, kind, floors in buildings:
        geom = from_wkb(raw)
        pin = candidate_point(geom, study, mask)
        if pin is None:
            continue
        occupants = [places[i] for i in tree.query(geom, predicate="covers")]
        food = food_evidence(occupants, subtype, kind, profile)
        if not food:
            continue
        addresses_here = [
            addresses[i][3] for i in address_index.query(geom, predicate="covers")
        ]
        area = abs(geod.geometry_area_perimeter(geom)[0]) * 10.7639104
        if area <= 0:
            continue
        records[id] = dict(
            id=id,
            point=[pin.x, pin.y],
            geometry=mapping(geom),
            subtype=subtype,
            kind=kind,
            floors=floors,
            area=round(area),
            address=next(iter(sorted(set(addresses_here))), None),
            occupants=[
                dict(id=p["id"], name=p.get("name"), category=p.get("category"))
                for p in occupants
            ],
            foodEvidence=[p["id"] for p in food],
        )
    directory = Path("data") / city["id"]
    directory.mkdir(exist_ok=True)
    output = directory / "discovery-buildings.json.gz"
    output.with_suffix(".tmp").write_bytes(
        gzip.compress(
            json.dumps(
                dict(
                    release=meta["release"],
                    buildings=[records[k] for k in sorted(records)],
                ),
                separators=(",", ":"),
            ).encode(),
            mtime=0,
        )
    )
    output.with_suffix(".tmp").replace(output)
    print(city["name"], len(records), flush=True)
