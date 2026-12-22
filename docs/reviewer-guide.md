# Reviewer walkthrough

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
- **Site scores.** Central study areas compare competition, complementary businesses, commercial activity, building density, and road infrastructure. Scores range from 0 to 100. Missing indicators receive no weight, and a site needs at least three comparable indicators. [Scoring methodology](methodology.md)
- **Building and cost evidence.** A mapped occupant provides evidence of a building's use. Vacancy, permitted use, unit size, and lease terms require independent verification. Startup estimates include their source and scope where a benchmark exists. [Discovery methodology](discovery.md)

## Testing

Run from the repository root after `npm ci`:

```bash
npm test
npm run typecheck
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e
```

Vitest checks the scoring engine, data, building markers, and financial calculations. Playwright starts a production server on port **3148** and tests complete workflows, including city detection, map interaction, charts, saved sites, simulation, and export. To use installed Google Chrome, run `GEOJEO_CHROME_CHANNEL=chrome npm run test:e2e`. To test a running deployment, set `GEOJEO_TEST_URL` to its base URL.

For a quick API check against the local server, this request should return Miami with `exact: true`. The coordinate order is longitude, latitude.

```bash
curl -fsS http://127.0.0.1:43170/api/cities \
  -H 'Content-Type: application/json' \
  -d '[-80.1918,25.7617]'
```

CI also runs the Python extraction tests and verifies the published manifests. [Data regeneration](data-regeneration.md)
