# GeoIntel

**Find the right place for your next business.**

GeoIntel helps an entrepreneur shortlist sites for a field visit. Select one of 15 business types, choose a straight-line radius, and explore six distinct candidate areas in Central Austin. Inspect the actual businesses behind a score, compare up to three sites under identical assumptions, save notes locally, and export a CSV or printable report.

![GeoIntel market map with real Austin opportunities and location indicators](docs/screenshots/explorer.png)

**[Open the public Vercel preview](https://quick-beryl-j8pbg40.tmp.now)**. The temporary deployment expires December 15, 2026 at 09:10 PM CST unless claimed by its owner.

## Run locally

Use Node.js 24 and npm. The geographic data and default scoring reference tables are included. No accounts, database, API keys or Python installation are needed to run the web application.

```bash
npm ci
npm run dev
```

Open [the local workspace](http://localhost:3000). For the production build, run `npm run build` followed by `npm start`. The install step prepares local vector tiles and copies MapLibre’s worker from the locked package into the public asset directory.

## Explore a market

1. Select a business and a radius between 0.25 and 5 miles.
2. Choose **Find opportunities** to rank eligible grid cells. Click a numbered map marker or a ranked row to select its center.
3. Search a business name or address, click the map, or draw a polygon with the pencil tool. The polygon restricts recommendation centers. Each center still uses the selected circular radius.
4. Use **View analysis** to inspect component percentiles, competitors, complementary places, infrastructure and coverage. Map layers include building footprints, commercial activity, opportunity cells and neutral places.
5. Change scoring weights, add locations to Compare, or save a location with a custom name and note. Export includes the selected site and comparison sites.

## Regional data

The pinned Overture release is **2026-11-18.0**, extracted **2026-12-15 UTC**. Places supply identities, taxonomy, confidence, sources and contact details. Buildings, Transportation, Base and Divisions supply geographic context. Addresses support independent street-address searches. Overture supplies both the evidence behind each score and the map on which it appears. [Release catalog](https://stac.overturemaps.org/2026-11-18.0/catalog.json) · [Dataset manifest](public/data/manifest.json)

| Layer | Published coverage |
| --- | ---: |
| Place records, including known closed records | 71,782 |
| Place records after excluding known closures | 69,023 |
| Distinct primary place categories | 1,450 |
| Building footprints in the buffered query | 261,138 |
| Road segments in the buffered query | 71,025 |
| Searchable address points inside the study rectangle | 51,258 |

The study bounds run from 97.784°W to 97.691°W and 30.234°N to 30.319°N. The 8.2 km analysis buffer covers the maximum radius at the edge. The supported study area is Central Austin. The project makes no coverage claim for the entire metro or other cities. City of Austin planning areas provide human-readable names for the results. [City planning areas](https://data.austintexas.gov/d/inrm-c3ee) · [Source notices](public/licenses/NOTICE.txt)

## Reproduce the extraction

Use Python 3.12 and an environment with network access to Overture STAC, public S3 and DuckDB's extension registry.

```bash
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r scripts/requirements.txt
python scripts/extract_overture.py --city Austin --release 2026-11-18.0 --bounds -97.784 30.234 -97.691 30.319 --output public/data
python scripts/neighborhoods.py
python scripts/validate_data.py
npm run data:precompute
npm run build
```

The extractor also accepts `--release latest`. The manifest always records the resolved release. It inspects each GeoParquet schema, selects intersecting STAC partitions, filters bounding boxes in DuckDB, deduplicates Places by ID, and publishes content-addressed gzip files. Independent validation checks checksums, uniqueness, coordinate ranges, geometry validity and aggregate counts. Extraction errors stop publication. The manifest reports missing attributes and duplicate counts. Run a new city's extract into a separate directory before changing the application configuration. [Official DuckDB guide](https://docs.overturemaps.org/getting-data/duckdb/) · [Places schema and taxonomy](https://docs.overturemaps.org/guides/places/)

## Architecture and scoring

```mermaid
flowchart LR
    A[Overture GeoParquet] --> B[DuckDB and Python]
    B --> C[Regional manifest and compressed files]
    C --> D[RBush indexes and H3 metrics]
    D --> E[Next.js analysis route]
    E --> F[React workspace]
    C --> G[MapLibre map]
    G --> F
    F --> H[Saved sites and reports]
```

The stack includes Next.js App Router, React, strict TypeScript, Tailwind CSS, Lucide, MapLibre, Recharts, Zod, Turf, H3 and RBush. Python uses DuckDB and Shapely for extraction and geographic processing. The static initial page contains a real ranked result. Server-side analysis keeps the full place/contact dataset out of the initial browser payload.

Default weights are 30% competition gap, 25% complementary businesses, 20% commercial activity, 15% building density and 10% road infrastructure. Each raw metric is ranked against eligible Central Austin centers for the same category and radius. The normalized weighted average yields an explainable 0–100 score. Water, mapped unsuitable land and insufficiently developed cells are excluded. Missing infrastructure components receive no weight. Results need three comparable components. [Full methodology](docs/methodology.md) · [Architecture and tradeoffs](docs/architecture.md)

## Verification

```bash
npm test
python3 -m unittest discover -s tests -p 'test_*.py'
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e
```

Playwright starts a local production server. To use installed Google Chrome, set `GEOINTEL_CHROME_CHANNEL=chrome`. Tests cover spatial math, taxonomy matching, eligibility, weight normalization, source-file loading, ranking, compatible comparisons, safe contact links, persistence, reports, real browser interaction and mobile layout.

## Deployment

Deploy the project root as a Next.js application on Vercel with Node 24. Use `npm ci` and `npm run build`. The prebuild step verifies the scoring snapshot signature and refreshes it when the dataset or model changes. The read-only API's file trace includes its regional inputs. Map assets, glyphs and business data are bundled. No external map service or paid AI service is required.

```bash
npx vercel login
npx vercel --prod
```

## What the application does not measure

GeoIntel does not directly measure foot traffic, population density, consumer spending, rent, business revenue, real-time traffic, market demand, property availability, zoning compliance or profitability. A score is a geographic screening heuristic. Field visits, lease research and local due diligence remain necessary.

## Known limitations and future improvements

- The supported rectangle covers Central Austin. Supplemental neighborhood names describe planning areas, and recommended centers do not identify an available parcel.
- Commercial activity represents mapped establishments. Category matching can miss local terminology. Conservative ID deduplication can retain two records for one real venue.
- Building and road aggregates use small H3 bins and approximate circle coverage. Road proximity represents mapped infrastructure. Travel time and customer accessibility would require a routing model.
- Search uses local address and place text. Saved notes belong to the current browser. The live map requires WebGL.
- Extending the region would benefit from a multi-region tile catalog, granular release quality monitoring and validation against independently observed business outcomes.

## Measured performance

On the included Austin extract, a warm one-mile point analysis took 21.2 ms at the median over 25 runs. A warm five-mile bakery ranking took 0.4 ms at the median. The first point analysis, including data validation and index construction, took 1.29 seconds. [Benchmark setup and results](docs/performance.md)

![GeoIntel mobile workspace](docs/screenshots/mobile.png)

## Technical submission

The core engineering choice is to separate exploration from measurement. Discovery reweights precomputed, release-specific H3 metrics across eligible cells. Point analysis queries the underlying records at the exact selected coordinates. Both paths share classification rules and metric definitions. This keeps interactive ranking fast and preserves the ability to inspect the individual records behind a site's score.

The repository includes the regional snapshot, its validator, the extraction pipeline, browser screenshots, executable tests and reproducible performance measurements.
