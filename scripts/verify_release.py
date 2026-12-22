"""Verify the bundled release from the repository root without downloading source data."""

import gzip
import hashlib
import json
from pathlib import Path
from validate_data import validate


def read(path):
    return json.loads(path.read_bytes())


def snapshot(path):
    return json.loads(gzip.decompress(path.read_bytes()))


def check_files(root, names):
    paths = {root / name for name in names}
    assert paths == set(root.glob("*.json.gz")), f"Missing or unreferenced files in {root}"
    for path in paths:
        assert hashlib.sha256(path.read_bytes()).hexdigest()[:12] == path.name.split(".")[1], path


def main():
    national = Path("data/us")
    profiles = snapshot(national / "place-markets.json.gz")
    release = read(Path("config/region.json"))["release"]
    assert profiles["release"] == release
    for folder in ["areas", "outskirts"]:
        root = national / folder
        index = read(root / "manifest.json")
        assert index["release"] == release and index["categories"] == profiles["categories"]
        assert set(index["states"]) == {p.name[11:13] for p in national.glob("boundaries-*.json.gz")}
        check_files(root, index["states"].values())

    anchors = Path("data/site-anchors")
    sites = read(anchors / "manifest.json")
    models = read(Path("config/building-models.json"))
    assert models.keys() == sites.keys()
    check_files(anchors, [s["file"] for s in sites.values()])
    assert snapshot(Path("data/discovery-peers.json.gz"))["release"] == release
    tiles = Path("public/city-models")
    verified_tiles = set()
    for city in read(Path("config/cities.json")):
        root = Path("public/data") / city["directory"]
        if not (root / "manifest.json").exists():
            continue
        ident = city["id"]
        manifest = read(root / "manifest.json")
        assert manifest["release"] == city["release"] == release
        assert snapshot(Path("data") / ident / "discovery-buildings.json.gz")["release"] == release
        validate(root)
        check_files(root, manifest["assets"].values())
        model = models[ident]
        assert sites[ident]["release"] == model["release"] == release
        assert sites[ident]["buildingsRevision"] == model["revision"]
        files = list((tiles / ident / model["revision"]).glob("*/*.pbf"))
        assert len(files) == model["tiles"]
        digest = hashlib.sha256()
        for path in sorted(files, key=lambda p: (int(p.parent.name), int(p.stem))):
            digest.update(gzip.decompress(path.read_bytes()))
        assert digest.hexdigest()[:12] == model["revision"], ident
        verified_tiles.update(files)
    assert verified_tiles == set(tiles.rglob("*.pbf"))
    print(f"Verified published manifests and {len(verified_tiles)} building tiles for {release}.")


if __name__ == "__main__":
    main()
