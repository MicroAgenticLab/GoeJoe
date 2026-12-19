# Architecture

```mermaid
flowchart LR
  O[Overture release and STAC catalog] --> D[Python and DuckDB]
  D --> F[Validated regional files and manifest]
  F --> I[Node RBush indexes]
  I --> H[H3 reference tables]
  H --> A[Next.js analysis route]
  I --> A
  A --> R[React workspace]
  F --> M[MapLibre worker and native map layers]
  M --> R
  R --> L[Browser saved locations]
  R --> E[CSV and printable reports]
```

The Next.js App Router serves a city-scoped server-rendered exploration and a bounded Node route for searches and point analysis. The pinned regional dataset ships with the application. Running the app requires neither a database nor access to the Overture cloud bucket. MapLibre renders a local vector basemap with local font glyphs. Roads, land, water and footprints are tiled at zooms 10–14 during installation or build. The map requests visible vector tiles and overzooms the regional tiles for closer inspection.

DuckDB inspects the live schema and applies spatial filters to STAC-selected remote GeoParquet partitions. Python handles conservative identity deduplication, footprint aggregation, clipping, validation and compressed publication. Asset names contain a digest of their bytes. The manifest is replaced last on the same filesystem, so readers see a complete release. Deploy the app and manifest together after refresh.

Raw geographic indexes are initialized per Node process. Deployment precomputes the eligible H3 reference metrics for each supported category and radius, using the same measurement code as interactive point analysis. A signature binds the reference artifact to the manifest, category mappings and raw-model revision. A stale or missing snapshot falls back to exact computation. Weight changes only rescore the stored raw metrics. Model changes require an increment to the raw-model revision in lib/reference-data.ts.

The request boundary validates category, radius, coordinates, weights, number of selected locations and polygon size. The client cancels superseded requests. Per-process reference caches have bounded size. Large production regions would benefit from background preprocessing, tiled geometry and a spatial database. This version favors a reproducible regional download and a single deployment.

Map records remain untrusted text. React escapes text, external website links allow HTTP(S), and telephone links require valid characters. CSV strings with formula prefixes are neutralized. Personal notes stay in this browser's local storage.

## City workspaces

The original Austin implementation used a process-wide spatial index and reference snapshot. Each request now resolves a registered city before reading data. AsyncLocalStorage isolates requests, the raw index cache holds at most two cities, and ranking cache keys include the city. Only the active city’s map sources and place markers reach the browser. A city change unmounts its active requests and map, while panel resizing keeps the current map instance and camera.

The city catalog contains geographic defaults. Validated per-city manifests supply availability, release, extraction date, coverage and analytical layers. Snapshot signatures, vector tile revisions and share URLs bind results to the relevant dataset. Existing saved records without a city identifier belong to Austin.
