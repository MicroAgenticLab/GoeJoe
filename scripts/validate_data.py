"""Validate a published snapshot independently of extraction, including release asset hashes."""

from pathlib import Path
import argparse, gzip, json, hashlib
from shapely.geometry import shape


def validate(root):
    manifest = json.loads((root / "manifest.json").read_text())
    counts = manifest["counts"]
    for key, filename in manifest["assets"].items():
        assert Path(filename).name == filename, "Unexpected path in manifest"
        raw = (root / filename).read_bytes()
        assert hashlib.sha256(raw).hexdigest()[:12] == filename.split(".")[1], filename
        rows = json.loads(gzip.decompress(raw))
        if key == "places":
            assert len(rows) == counts["places"] == len({p["id"] for p in rows})
            assert all(
                -180 <= p["x"] <= 180
                and -90 <= p["y"] <= 90
                and isinstance(p["sources"], list)
                for p in rows
            )
        elif key == "addresses":
            assert len(rows) == counts["addresses"]
            assert all(len(row) == 6 and row[3] for row in rows)
        elif key in ("roads", "buildings", "context", "boundaries"):
            assert rows["type"] == "FeatureCollection"
            assert all(shape(f["geometry"]).is_valid for f in rows["features"])
        elif key == "exclusions":
            assert shape(rows["geometry"]).is_valid
        elif key == "infrastructure":
            assert all(min(row[2:]) >= 0 for row in rows)
    print("Verified", manifest["city"], manifest["release"], counts)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--output", type=Path, default=Path("public/data"))
    validate(p.parse_args().output)
