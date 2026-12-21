# GeoJeo

GeoJeo helps entrepreneurs compare local markets, investigate mapped business locations, and estimate opening costs. Start with the public app for a walkthrough or run the same datasets locally. [Production app](https://geojeo.vercel.app/) · [Source repository](https://github.com/MicroAgenticLab/GoeJoe)

## Five-minute reviewer walkthrough

| What to test | Action | Expected result with the bundled data |
| --- | --- | --- |
| Nationwide search | In **Explore**, open **Choose city**, type **Miami, Florida**, and select **Miami, FL**. | The city header and map switch to Miami. **City market profile** shows **47,910 mapped places**, including **187 coffee shops**. The county section identifies **Miami-Dade County**. [Direct link](https://geojeo.vercel.app/?city=miami) |
| City names shared by multiple states | Search **Portland Maine** and choose **Portland, ME**. Then search **Portland Oregon**. | The two choices have distinct state labels and URLs. Reloading a selected URL restores that locality. |
| Location detection | Open **Choose city → Detect my city**. Allow the browser location prompt. To reproduce Miami in Chrome, set longitude **−80.1918**, latitude **25.7617** in DevTools’ **Sensors → Location** override first. | In Miami, the matching boundary selects **Miami, FL**. Outside a mapped locality, a nearby same-state suggestion requires confirmation. Denying permission leaves manual search available. |
| Cross-city navigation | From Miami, open **Discover Opportunities**. | Miami stays selected. The citywide evidence panel shows any qualifying gaps or explains that the peer threshold was not met. [Direct link](https://geojeo.vercel.app/discover?city=miami) |
| Detailed Market DNA | Open the [Austin discovery workspace](https://geojeo.vercel.app/discover?coverage=study&city=austin). Keep the default study center and **1 mi** radius. Press the green **Discover opportunities** button. | The evidence identifies **16 mapped bakeries**, **39.6 expected**, and **8 peer areas**. Open **Neighborhood Twins** to inspect the underlying comparisons. |
| Physical and financial evidence | In Austin's result, open **Buildings**, choose a structure, then open **Costs**. Expand the local worksheet or scenario comparison. | The map selects a real footprint. The panel shows its Overture ID, mapped food-service evidence, and verification needs. Costs include a source-linked benchmark. A full itemized capital total requires all expense inputs, a reserve duration, and contingency. |
| Save and export | Click **Save**, reopen the saved opportunity, then **Report & exports → JSON**. Try **Print / PDF** as well. | The same browser restores the saved plan. JSON includes the dataset release, peer evidence, financial assumptions and due diligence. The print dialog supports saving a PDF. |
| Responsive navigation | Set the viewport to **390 × 844**, switch between Explore and Discover, then toggle the theme. | The primary controls remain reachable, the selected city persists across workspaces and the theme follows the user. |

### Know which data you are testing

- **48,462 selectable localities** cover every state, Washington, DC, and Puerto Rico. **48,424** have a matched 2024 boundary and pinned Overture city-level counts. The remaining directory entries show the available county context.
- **National city profiles** count mapped places inside each locality’s polygon. Explore displays 15 business categories. Discover tests coffee shops and bakeries against similarly sized localities with comparable non-food business mixes. County Business Patterns figures appear separately and count employer establishments.
- **Austin, Round Rock and Georgetown** additionally support a drawn area or radius, neighborhood-level peer matching, screened building pins, and an itemized startup worksheet. A structure's presence and mapped use warrant investigation. Vacancy, unit size and zoning require independent verification.

![GeoJeo discovery workspace with controls, a study map and ranked opportunities](docs/screenshots/discovery.png)

## Run locally from a fresh clone

Use Node.js 24 and npm. All datasets needed to run the app are in the repository. The install step builds local map tiles and copies the MapLibre worker. Python is needed only for data refresh or the Python extraction tests.

```bash
git clone https://github.com/MicroAgenticLab/GoeJoe.git geojeo
cd geojeo
npm ci
npm run build
npm start -- --hostname 127.0.0.1 --port 43170
```

Check that the terminal identifies this project as `geojeo@1.0.0` and reports `Ready`. The browser header should say **GeoJeo**. If the terminal reports `EADDRINUSE`, another process owns the port. Run `npm start -- --hostname 127.0.0.1 --port 43171` and open [GeoJeo on port 43171](http://127.0.0.1:43171/).

Open [local Explore](http://127.0.0.1:43170/) or [local Austin discovery](http://127.0.0.1:43170/discover?coverage=study&city=austin). Port **43170** is intentional. For development, stop the production server and run `npm run dev -- --hostname 127.0.0.1 --port 43170`. If the port is already in use, choose a free port and update the browser URL to match.

### Quick API checks

With the local production server running, execute these in a second terminal.

```bash
curl -fsS 'http://127.0.0.1:43170/api/cities?q=Miami%20Florida'
curl -fsS -X POST http://127.0.0.1:43170/api/cities \
  -H 'Content-Type: application/json' -d '[-80.1918,25.7617]'
curl -fsS -X POST http://127.0.0.1:43170/api/discover \
  -H 'Content-Type: application/json' \
  -d '{"city":"austin","point":[-97.738,30.276],"radius":1}'
```

The first response lists Miami, FL. The second returns city ID `miami` and `exact: true`. The third includes the study area, peer comparisons, opportunities, and structures for release `2026-11-18.0`. Device location requires HTTPS or localhost and browser permission. A blocked street tile service can leave the national map background blank while the data panels and search remain usable.

## Check citywide and outskirts coverage

Choose a city in Explore or Discover. **City and outskirts** includes mapped businesses across the whole 2024 Census locality and a five-kilometer exterior band, which can include neighboring municipalities. The green outline is the city boundary. Use **Coverage → City limits** or **Outskirts only** to inspect either separately. The City market profile and peer-locality evidence always describe the municipal boundary. County employer totals have their own geography.

1. Open [Austin](https://geojeo.vercel.app/?city=austin), choose a business type and compare the three coverage settings. The combined business count equals the city count plus the outskirts count.
2. Select an outer map dot or **Market area** option to see the observed count and the expected count based on the selected coverage area's business mix. The list includes every occupied grid cell, sorted by the difference between expected and observed counts.
3. Open **Simulator** to model a net opening or closure for the selected scope or cell. **Open central study area** accesses the higher-detail road, building and site scoring tools for Austin, Round Rock and Georgetown. **View whole city** returns to the full footprint.

**Check the sidebar charts.** Open [Miami Explore](https://geojeo.vercel.app/?city=miami). Under **Businesses by category**, expand **Show all 15 categories** to see each count inside Miami city limits. Select a market area to see **Observed vs. expected** for the selected business type. Change coverage or business type and verify the comparison updates. **Show whole city** clears the area comparison. In Austin, **County market comparison** charts Travis County’s local and expected employer counts on one scale. Expand **How areas are compared** for separate inside-city and outskirts totals. Discover uses the same chart conventions for peer counts and ranking factors.

**Check marker placement.** In Austin, Round Rock or Georgetown, click a yellow rank on the overhead map or its matching sidebar row. The camera moves to 3D and the decision panel opens. The number sits over a mapped footprint with a compatible occupant, at the displayed roof height. Switch to **2D** to check the same footprint from above. In cities without building-level screening, numbered markers identify market areas. Building use is inferred from mapped occupants. Vacancy, lease terms and permits require separate verification. Regenerate the building index after the city-model extract with `python scripts/site_anchors.py` using the same cached release and Census inputs.


To regenerate the nationwide area data, prepare the source partitions and Census polygons with `scripts/us_place_markets.py` and its existing Census prerequisites. Run `.venv/bin/python scripts/city_market_areas.py` and `.venv/bin/python scripts/city_market_areas.py --outskirts`. Each run publishes content-addressed state files and a manifest with the pinned release. Municipal counts are reconciled against the city profiles for every locality and category. Localities without a matched polygon show county context only.

## Explore a central study area

1. Select a business and a radius between 0.25 and 5 miles.
2. Choose **Find opportunities** to rank candidate buildings. Click a numbered marker or ranked row to select the building and score its actual location.
3. Search a business name or address, click the map, or draw a polygon with the pencil tool. The polygon restricts recommendation centers. Each center still uses the selected circular radius.
4. Use **View analysis** to inspect component percentiles, competitors, complementary places, infrastructure and coverage. Map layers include building footprints, commercial activity, opportunity cells and neutral places.
5. Change scoring weights, add locations to Compare, or save a location with a custom name and note. Export includes the selected site and comparison sites.

## Review the Market Simulator and Neighborhood Twins

1. Open [Round Rock Explore](https://geojeo.vercel.app/?coverage=study&city=round-rock&radius=0.25), select a ranked site and open **Simulator** in the primary navigation. The baseline inherits the site, category, weights and radius.
2. Choose **Open competing businesses**, leave the count at one and use the study center. Select **Add change → Run simulation**. The competition count increases by one. A percentile or rounded score can stay the same. Use **Before** and **Scenario map** to inspect the geographic changes.
3. Try closing a mapped competitor or adding a complementary business. For residential and commercial developments, enter a building count and footprint per building in square meters. Both model physical development. For a category comparison, select a new category, add the change and run it against the original category’s fixed reference.
4. Expand **Updated opportunity rankings**, then **Save scenario** and compare it from the saved-run selector. **Undo** edits the draft, **Run simulation** calculates it, and **Reset** restores the baseline. JSON preserves inputs, release and results. CSV and Print / PDF summarize the comparison. Saved scenarios are local to the browser and study city.
5. In Austin Discover, open **Open central study area** and run the default search. Open **Neighborhood Twins → Inspect peer maps** and change the peer. Compare observed businesses, business mix, road and building densities, classification coverage and the expected count implied by that peer.

To verify a simulation directly, run this against your local production server. The response contains the original and simulated site, updated rankings, mapped comparison points, tile revision and Overture release. For this request, `after.metrics.competitors` exceeds `before.metrics.competitors` by one.

```bash
curl -fsS http://127.0.0.1:43170/api/simulate \
  -H 'Content-Type: application/json' \
  -d '{"city":"round-rock","category":"coffee_shop","target":"coffee_shop","point":[-97.679,30.509],"radius":0.25,"weights":[30,25,20,15,10],"edits":[{"kind":"competitor","point":[-97.679,30.509],"count":1,"footprint":200}]}'
```

The detailed site simulator operates in the three published regional study areas. It applies hypothetical changes in memory and recalculates affected H3 candidates, including newly eligible cells. Population, traffic, rent, revenue and demand projections are outside this model. Regional scoring and peer comparisons use the pinned Overture release.

## Regional data

All three published study areas use Overture release **2026-11-18.0** and an **8.2 km** analysis buffer. The manifest records geographic bounds, extraction date, missing fields and content-addressed layers. Neighborhood planning areas supplement Austin. Street names identify candidates where neighborhood data is unavailable.

| Study area | Extracted UTC | Buffered places | Buildings | Road segments | Searchable addresses |
| --- | --- | ---: | ---: | ---: | ---: |
| [Central Austin](public/data/manifest.json) | Dec 15, 2026 | 71,782 | 261,138 | 71,025 | 51,258 |
| [Round Rock](public/data/round-rock/manifest.json) | Dec 16, 2026 | 24,168 | 186,815 | 44,811 | 22,667 |
| [Georgetown](public/data/georgetown/manifest.json) | Dec 16, 2026 | 8,518 | 99,834 | 31,230 | 16,374 |

Use the city selector in either workspace to search 48,462 U.S. places, towns and townships by city or state. **Detect my city** requests browser permission and selects the matching Census boundary. Outside a mapped city the app offers a nearby same-state match for confirmation. Nationwide workspaces display the selected location and a county employer-establishment comparison. The three detailed Texas study areas also provide neighborhood scoring, physical building screening and startup planning. Collapse or drag either side panel, fold the overview or enter fullscreen to expand the map. After panning, **Search this area** filters eligible centers. **Share** copies a URL with city, category, weights, radius, release and selected coordinates. The recipient confirms before using a different release.

## National city directory

National search uses 2025 Census Gazetteer place and active town/township records. The marker uses the Census reference coordinate. Detection uses 2024 generalized cartographic boundaries and checks mapped places before overlapping townships. Small boundaries and vintage differences can affect matches. County comparisons use 2023 County Business Patterns and the county containing that reference point. Missing industry counts remain unknown. The snack and beverage industry includes more than coffee shops. The county comparison uses up to 15 similarly sized county employer markets and requires at least three reported peer counts.

Rebuild the directory with `.venv/bin/python scripts/us_cities.py`, then generate city-level Overture counts with `.venv/bin/python scripts/us_place_markets.py`. Run them in that order from the repository root with the extraction dependencies installed. The second command downloads seven STAC-selected partitions into the ignored cache and spatially joins their place points to the original locality polygons. Static snapshots are included for normal operation. [Census Gazetteer](https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.html) · [Cartographic boundaries](https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html) · [County Business Patterns](https://www.census.gov/programs-surveys/cbp.html)

## Reproduce the extraction

Use Python 3.12 and an environment with network access to Overture STAC, public S3 and DuckDB's extension registry.

```bash
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r scripts/requirements.txt
python scripts/extract_overture.py --city-id round-rock
python scripts/validate_data.py --output public/data/round-rock
npm run data:precompute
npm run build
```

City IDs and default study bounds are defined in `config/cities.json`. The optional `--boundary` argument accepts a GeoJSON Polygon or MultiPolygon, and `--buffer-km` sets the extraction buffer. The extractor also accepts `--release latest`. The manifest always records the resolved release. It inspects each GeoParquet schema, selects intersecting STAC partitions, filters bounding boxes in DuckDB, deduplicates Places by ID, and publishes content-addressed gzip files. Independent validation checks checksums, uniqueness, coordinate ranges, geometry validity and aggregate counts. Extraction errors stop publication. The manifest reports missing attributes and duplicate counts. Run a new city's extract into a separate directory before changing the application configuration. [Official DuckDB guide](https://docs.overturemaps.org/getting-data/duckdb/) · [Places schema and taxonomy](https://docs.overturemaps.org/guides/places/)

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

The stack includes Next.js App Router, React, strict TypeScript, Tailwind CSS, Lucide, MapLibre, Recharts, Zod, Turf, H3 and RBush. Python uses DuckDB and Shapely for extraction and geographic processing. The server-rendered workspace contains a real ranked result. Server-side analysis keeps the full place/contact dataset out of the initial browser payload.

Default weights are 30% competition gap, 25% complementary businesses, 20% commercial activity, 15% building density and 10% road infrastructure. Each raw metric is ranked against eligible centers in the same city for the same category and radius. The normalized weighted average yields an explainable 0–100 score. Water, mapped unsuitable land and insufficiently developed cells are excluded. Missing infrastructure components receive no weight. Results need three comparable components. [Full methodology](docs/methodology.md) · [Architecture and tradeoffs](docs/architecture.md)

## Automated verification

From the cloned project after `npm ci`, run:

```bash
npm test
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e
```

Vitest covers the analysis engine, source data, nationwide city selection, boundary detection, building-pin invariants, and finance. Playwright starts a local production server on port **3148** and exercises thirteen browser journeys. To use installed Google Chrome, run `GEOINTEL_CHROME_CHANNEL=chrome npm run test:e2e`. To test the deployed build, run `GEOINTEL_TEST_URL=https://geojeo.vercel.app npm run test:e2e` after installing Chromium. On Linux systems missing browser libraries, Playwright provides `npx playwright install --with-deps chromium`.

Optional Python verification uses the project's extraction environment:

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r scripts/requirements.txt
.venv/bin/python -m unittest discover -s tests -p 'test_*.py'
```

The Python tests exercise record normalization, polygon holes, concavity, multipolygons, exclusion masks, and occupancy evidence. [Detailed discovery methodology](docs/discovery.md) · [Benchmarks](docs/performance.md) · [Mobile screenshot](docs/screenshots/discovery-mobile.png)

## Deployment

[Open GeoJeo in production](https://geojeo.vercel.app/). The Vercel project is linked to this repository.

Deploy the project root as a Next.js application on Vercel with Node 24. Use `npm ci` and `npm run build`. The prebuild step verifies the scoring snapshot signature and refreshes it when the dataset or model changes. The read-only API's file trace includes its regional inputs. Regional map assets, geographic boundaries and business counts are bundled. Nationwide maps load street tiles from OpenStreetMap. City selection and county comparisons operate independently of that tile service.

```bash
npx vercel login
npx vercel --prod
```

## What the application does not measure

GeoJeo does not directly measure foot traffic, population density, consumer spending, rent, business revenue, real-time traffic, market demand, property availability, zoning compliance or profitability. A score is a geographic screening heuristic. Field visits, lease research and local due diligence remain necessary.

## Known limitations and future improvements

- Each dataset covers its configured study rectangle. Supplemental neighborhood names describe planning areas, and recommended centers do not identify an available parcel.
- Commercial activity represents mapped establishments. Category matching can miss local terminology. Conservative ID deduplication can retain two records for one real venue.
- Building and road aggregates use small H3 bins and approximate circle coverage. Road proximity represents mapped infrastructure. Travel time and customer accessibility would require a routing model.
- Search uses local address and place text. Saved notes belong to the current browser. The live map requires WebGL.
- Extending the region would benefit from granular release quality monitoring and validation against independently observed business outcomes.

## Measured performance

On the included Austin extract, a warm one-mile point analysis took 21.2 ms at the median over 25 runs. These historical timings predate the building-based rankings. The first point analysis, including data validation and index construction, took 1.29 seconds. [Benchmark setup and results](docs/performance.md)

![GeoJeo mobile workspace](docs/screenshots/mobile.png)

## Technical submission

The core engineering choice is to separate exploration from measurement. Explore uses release-specific H3 metrics as the comparison distribution and scores each candidate at a point inside its building. Point analysis queries the underlying records at the exact selected coordinates. Both paths share classification rules and metric definitions. This keeps interactive ranking fast and preserves the ability to inspect the individual records behind a site's score.

The repository includes the regional snapshot, its validator, the extraction pipeline, browser screenshots, executable tests and reproducible performance measurements.

## Review the interactive 3D buildings

![Austin building footprints extruded by height with business relationships highlighted](docs/screenshots/buildings-3d.png)

1. Open Austin, Round Rock or Georgetown in Explore or Discover. The initial view looks straight down across the full market. Regular dots cluster at lower zooms. The yellow numbered opportunities remain separate. Select a market area and choose **Street view** to inspect real building footprints at neighborhood scale.
2. Where available, labels use the mapped neighborhood, building or address. A named occupant or a nearby street can identify the vicinity. Coordinates remain available when no name is known. Expand **Map legend** to identify marker and building colors. Select a yellow marker to review observed and expected counts, nearby competitors, cost benchmarks and verification needs. Save or compare the opportunity, or export the decision as a CSV. Click an extruded structure or choose **Building controls → Inspect visible building**. The panel identifies the Overture parent building, any selected part, footprint area, mapped occupants, height provenance and screening evidence. **Analyze location** opens the associated market area or study point. **Save building**, **Compare building** and **Export report** operate on the identified footprint.
3. Switch between **2D** and **3D** without changing the analysis. Selecting a city starts an overhead view. Selecting a ranked opportunity switches to 3D. The camera controls support rotation, pitch and fullscreen. Disable **Illustrative heights** to show only mapped heights and floor-based estimates.
4. In central Austin Discover, run the bakery analysis and choose a structure in the Buildings tab. The selected building is highlighted on the 3D map. Screened food-service candidates have a dashed footprint outline. The panel names the relationship for the selected business category.

The full-city building layer covers the bounding extents of the three published Texas markets and their five-kilometer outskirts. To test another U.S. city, search for Miami, FL in Explore or Discover. Selecting or detecting a city opens an overhead overview. Click an opportunity to inspect its area in 3D. Choose **Show whole city** to fit its boundary and outskirts again. The analytical coverage stays citywide throughout. Outside the three detailed markets, building geometry and display heights stream from the OpenFreeMap basemap where mapped. WebGL rendering depends on device support. Mapped occupants indicate recorded activity. Vacancy, usable unit area, accessibility and permitted use require independent verification.

The pipeline inspects the pinned Overture Buildings and BuildingPart GeoParquet schema. A mapped height is the vertical **span**. Extrusion top equals base plus span. The base uses mapped minimum height, otherwise the minimum floor times 3.2 m where available, otherwise ground level. Missing spans use above-ground floors times 3.2 m, then an optional illustrative 4 m. The display assumptions and role colors are configurable in [building-display.json](config/building-display.json). Height assumptions do not enter scoring or capital estimates. [Overture building schema](https://docs.overturemaps.org/schema/reference/buildings/building/) · [Building parts](https://docs.overturemaps.org/schema/reference/buildings/building_part/)

To reproduce the models, install the extraction requirements, prepare the regional discovery snapshots, and run `.venv/bin/python scripts/city_models.py` from the project root. The script spatially joins mapped establishments to parent footprints, omits underground features, replaces a parent with its valid parts when present, and publishes revisioned zoom-14 vector tiles and a coverage manifest. MapLibre requests tiles for the visible viewport and overzooms them at street scale.
