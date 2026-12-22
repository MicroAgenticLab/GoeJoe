# Regenerating the published data

Run these commands from the repository root in a separate checkout. Serving the submitted app uses the committed snapshots. The full national rebuild reads remote GeoParquet partitions and needs network access, writable disk for Parquet caches, Python 3.12, Node.js 24 and DuckDB's spatial and httpfs extensions.

## Prepare the tools and sources

```bash
npm ci
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r scripts/requirements.txt
```

The submitted Overture release is **2026-11-18.0**. Regional bounds and buffers come from [cities.json](../config/cities.json). The regional extractor selects partitions through Overture STAC and checks the GeoParquet schema. The national directory combines the 2025 Gazetteer, 2024 cartographic boundaries and 2023 County Business Patterns. Source URLs and archive names are in [us_cities.py](../scripts/us_cities.py). Keep original downloads for later reproduction, especially the City of Austin planning-area feed, which can change in place.

## Build in dependency order

```bash
set -e
for city in austin round-rock georgetown; do
  python scripts/extract_overture.py --city-id "$city" --release 2026-11-18.0
done
python scripts/neighborhoods.py

python scripts/us_cities.py
python scripts/us_place_markets.py
python scripts/city_market_areas.py
python scripts/city_market_areas.py --outskirts

python scripts/discovery_buildings.py
npx --no-install tsx scripts/discovery-peers.ts
python scripts/city_models.py
python scripts/site_anchors.py
npm run data:precompute
```

- Each regional extraction stages and validates compressed assets, hashes their bytes and publishes its manifest last. Austin uses the root of `public/data/`. The other two cities have subdirectories. The extraction date records the actual run.
- The national steps write the directory, county records, boundaries and place profiles under `data/us/`. Both grid passes reuse original Census polygons and pinned Parquet partitions in `.cache/national/`. Each pass publishes its own state index.
- Discovery reads regional manifests and prepares screened buildings and comparable areas. The 3D generator writes revisioned tiles under `public/city-models/` and updates `config/building-models.json`. Keep its Parquet cache in `.cache/city-models/` through the anchor step. The anchor manifest binds each city's index to its tile revision.
- Precomputation reuses scoring tables when their signatures match. The production build also prepares regional basemap tiles from the current manifest. Installation copies the MapLibre worker.

## Validate and publish together

```bash
python -m unittest discover -s tests -p 'test_*.py'
python scripts/verify_release.py
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

A changed extract may leave previous hashed files beside new ones. Compare the old and new manifests and all runtime references before retiring a superseded revision in the release checkout. Keep currently served revisions available to their deployments. The verifier checks regional geometry and counts, state and anchor file hashes, building tile contents and revision agreement. Review the source dates in the attribution notice and the expected results in the reviewer guide. Publish the updated manifests, analytical snapshots, tile catalog and tiles together with the tested app.
