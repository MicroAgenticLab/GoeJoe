# <a href="https://geojeo.vercel.app/"><img src="app/icon.svg" width="32" height="32" alt=""> GeoJeo</a>

GeoJeo is a business location intelligence application for entrepreneurs evaluating where to open a business in the United States. It combines mapped businesses, building footprints, and Census records to answer two questions: how a local market compares with its peers, and which sites merit a closer look.

[Live application](https://geojeo.vercel.app/) · [Quick start](#quick-start) · [Reviewer walkthrough](#reviewer-walkthrough) · [Methodology](docs/methodology.md)

![GeoJeo Discover workspace showing a study area and ranked business opportunities](docs/screenshots/discovery.png)

## Features and coverage

| Workspace | Coverage | What you can do |
| --- | --- | --- |
| **Explore** | Nationwide | Search by city and state or use device location. Compare 15 business categories across city limits, the surrounding 5 km, or both. Inspect ranked market areas and compare local employer counts with county benchmarks. |
| **Discover** | Nationwide | Compare coffee shop and bakery counts with those of similar localities. Inspect observed counts, expected counts, and the peers behind a market gap. |
| **Central study areas** | Austin, Round Rock, and Georgetown, Texas | Rank candidate buildings, inspect footprints in 3D, adjust scoring weights, simulate openings and closures, compare neighborhoods, and review sourced startup cost estimates. |

The directory contains 48,462 localities across all 50 states, Washington, DC, and Puerto Rico. Of these, 48,424 match a Census boundary and have city-level business counts. The remaining entries show available county context. Saved sites, notes, and scenarios are stored in the current browser.

## Quick start

Use **Node.js 24** and **npm**. The repository includes the analytical datasets. Running the app requires no database, API key, or Python environment. Nationwide street maps and some building tiles load from external map services.

```bash
git clone https://github.com/MicroAgenticLab/GoeJoe.git geojeo
cd geojeo
npm ci
npm run build
npm start -- --hostname 127.0.0.1 --port 43170
```

When the terminal reports `Ready`, open [local GeoJeo](http://127.0.0.1:43170/). If port 43170 is in use, start GeoJeo with `--port 43171` and open [port 43171](http://127.0.0.1:43171/).

For development with hot reload, stop the production server and run:

```bash
npm run dev -- --hostname 127.0.0.1 --port 43170
```

## Reviewer walkthrough

These checks work against the live application or the local build. The expected values correspond to the bundled data.

| Check | Steps | Expected result |
| --- | --- | --- |
| City search and business counts | Search for **Miami, Florida** in **Choose city**. Expand **Businesses by category**. | Miami shows **47,910** mapped places inside city limits, including **2,808** restaurants. Selecting a market area adds an **Observed vs. expected** chart. [Miami Explore](https://geojeo.vercel.app/?city=miami) |
| Coverage and county benchmarks | Open Austin, switch between **City limits** and **Outskirts only**, then expand **How areas are compared**. | The coverage chart separates places inside the boundary from those in the exterior band. In the separate Travis County chart, snack and nonalcoholic beverage bars show **438 local** and **486.2 expected**. [Austin Explore](https://geojeo.vercel.app/?city=austin) |
| Ranked sites and reports | In Austin, select a yellow number on the map or its matching sidebar row. Open the decision panel and choose **Export report**. | The overhead map moves to the highlighted building in 3D. The panel explains the ranking, shows available competitor and cost evidence, and exports a CSV. |
| Neighborhood discovery | Open the central Austin study, keep the default center and **1 mi** radius, and choose **Discover opportunities**. Inspect the bakery result under **Neighborhood Twins**. | The bundled study identifies **16** mapped bakeries against **39.6** expected across **8** peer areas. The **Buildings** and **Costs** tabs expose the site evidence and planning assumptions. [Austin Discover](https://geojeo.vercel.app/discover?coverage=study&city=austin) |
| Scenario simulation | Select a ranked site in central Round Rock. Open **Simulator**, add one competing business at the study center, and run the scenario. | The simulated competitor count increases by one. The baseline stays available for comparison. [Round Rock study](https://geojeo.vercel.app/?coverage=study&city=round-rock&radius=0.25) |

To test **Detect my city**, allow browser location access over HTTPS or localhost. For a repeatable Miami check in Chrome, set latitude `25.7617` and longitude `-80.1918` in DevTools **Sensors** before requesting detection.

## Interpreting results

- **Market gaps.** Observed counts are mapped businesses of the selected type. For a citywide grid cell, the expected count applies the selected coverage area's business mix to the number of mapped places in that cell. Discover instead uses comparable localities or neighborhoods. A gap is a reason to investigate customer demand.
- **County comparisons.** County Business Patterns counts employer establishments. GeoJeo scales the median reported industry share from similarly sized counties to the local county total. The county is selected using the city's reference point, so its figures can cover a different geography from the city map.
- **Site scores.** Central study areas compare competition, complementary businesses, commercial activity, building density, and road infrastructure. Scores range from 0 to 100. Missing indicators receive no weight, and a site needs at least three comparable indicators. [Scoring methodology](docs/methodology.md)
- **Building and cost evidence.** A mapped occupant provides evidence of a building's use. Vacancy, permitted use, unit size, and lease terms require independent verification. Startup estimates include their source and scope where a benchmark exists. [Discovery methodology](docs/discovery.md)

## Testing

Run from the repository root after `npm ci`:

```bash
npm test
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e
```

Vitest checks the scoring engine, data, building markers, and financial calculations. Playwright starts a production server on port **3148** and tests complete workflows, including city detection, map interaction, charts, saved sites, simulation, and export. To use installed Google Chrome, run `GEOINTEL_CHROME_CHANNEL=chrome npm run test:e2e`. To test a running deployment, set `GEOINTEL_TEST_URL` to its base URL.

For a quick API check against the local server, this request should return Miami with `exact: true`. The coordinate order is longitude, latitude.

```bash
curl -fsS http://127.0.0.1:43170/api/cities \
  -H 'Content-Type: application/json' \
  -d '[-80.1918,25.7617]'
```

## Architecture and data

GeoJeo uses Next.js, React, TypeScript, and MapLibre GL. Python and DuckDB prepare the geographic snapshots. The application uses H3 cells and spatial indexes for analysis and serves the results through Next.js route handlers. [Architecture](docs/architecture.md)

| Directory | Contents |
| --- | --- |
| [app/](app/) | Pages, API routes, and application styles |
| [components/](components/) | Explore and Discover workspaces, maps, charts, and decision panels |
| [lib/](lib/) | Geographic queries, scoring, peer matching, simulation, and reporting |
| [config/](config/) | City definitions, release pins, and model assumptions |
| [data/](data/) and [public/data/](public/data/) | Analytical snapshots, regional map assets, and manifests |
| [scripts/](scripts/) and [tests/](tests/) | Data extraction, validation, precomputation, and automated tests |

The bundled Overture release is **2026-11-18.0**. National profiles use the **2025 Census Gazetteer**, **2024 locality boundaries**, and **2023 County Business Patterns**. Regional manifests record the study bounds, extraction date, asset revisions, and data coverage. [Austin manifest](public/data/manifest.json) · [Round Rock manifest](public/data/round-rock/manifest.json) · [Georgetown manifest](public/data/georgetown/manifest.json)

### Reproduce a regional extract

Data maintenance requires **Python 3.12** and network access to the source data and DuckDB extensions. The following example rebuilds the Round Rock regional extract using the release pinned in the city configuration.

```bash
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r scripts/requirements.txt
python scripts/extract_overture.py --city-id round-rock
python scripts/validate_data.py --output public/data/round-rock
python -m unittest discover -s tests -p 'test_*.py'
npm run data:precompute
npm run build
```

For nationwide profiles, run `scripts/us_cities.py` before `scripts/us_place_markets.py`. Generate municipal and exterior grid counts with `scripts/city_market_areas.py`, first with default arguments and then with `--outskirts`. For regional 3D models, prepare the discovery snapshots before running `scripts/city_models.py` and `scripts/site_anchors.py`. Regenerate the corresponding manifest with every extract.

## Deployment and attribution

The production app runs on Vercel. Deploy the repository root as a Next.js project with Node.js 24, `npm ci` as the install command, and `npm run build` as the build command. Include the committed snapshots and manifests in the deployment.

Data and font credits, upstream licenses, and attribution requirements are available in the repository. [Attribution notice](public/licenses/NOTICE.txt) · [License texts](public/licenses/)
