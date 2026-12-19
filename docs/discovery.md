# Discover Opportunities

The discovery workspace starts with a city and a one-mile study circle. A user can search for a local address or place, choose an Austin neighborhood, click a center, draw a polygon, or use the portion of the visible map inside the study bounds. Preferences are optional. The three result tabs cover market evidence, physical structures and startup costs.

## Geographic methodology

The initial concepts are coffee shops and bakeries. Both have broad support in the pinned Overture taxonomy, can be screened conservatively for food-service structures and have published US concept-level planning ranges. A bakery uses the café-and-bakery financial scenario.

1. The preparation script samples commercial fingerprints on a regular grid at the five supported radii. It retains 880 regional reference fingerprints. The API computes the selected area's fingerprint on demand. Geodesic circles use straight-line radii. Polygon area uses a local planar approximation.
2. Each fingerprint includes sector counts, distinct primary categories, classified share, establishment density and aggregated building count, footprint and road length per square kilometer. Infrastructure comes from H3 aggregates. Each establishment contributes to one sector in registry order.
3. Each investigated concept gets its own background distribution, with its matching places removed before computing sector similarity and business density. A square-root count transform reduces dominance by large sectors. Cosine similarity, log-density differences and available geographic features determine the peer score.
4. Eligible peers must use the same snapshot, have at least 12 mapped establishments, have at least 70% classified places, be within 25% of the target area, and reach 0.78 similarity. The search rejects overlapping circles and keeps up to nine mutually separated peers. Large radii may legitimately yield fewer than three eligible peers.
5. Each peer count is scaled by the ratio of background establishments. Discovery requires at least three peers, an expected median of at least one, and a lower quartile above the observed count. Ranking weights the relative gap at 55%, median peer similarity at 25%, complementary place share at 10% and classified place share at 10%. The result measures representation, with no revenue or customer-demand prediction.

## Physical screening

The building pass reads original Polygon and MultiPolygon geometries and IDs from the pinned Overture Buildings GeoParquet schema. It filters underground and incompatible mapped uses, invalid geometries, structures crossing the study boundary and structures intersecting the geographic exclusion mask. An STRtree joins each retained footprint to mapped places and address points. A qualifying footprint contains a food-service establishment and has a compatible mapped classification. Unclassified footprints must contain at least two distinct named food-service operators. Every point-on-surface must pass a geometry coverage check. Geodesic area measures the footprint. Commercial unit size, suitability for specific equipment, zoning and current leasing status require external verification. Nearby commercial activity alone never creates a candidate. The map shows at most 30 structures nearest the selected center. Inside this shortlist the building selector prioritizes screening evidence. A mapped food-service occupant contributes 40 points, compatible mapped classification 30 and an exact concept match 30.

| Study city | Screened food-service footprints |
| --- | ---: |
| Austin | 326 |
| Round Rock | 65 |
| Georgetown | 48 |

## Financial assumptions

The independent US ranges come from Coffee Shop Startups' 2022 concept guide. The optional Scooter’s endcap scenario uses its published franchise range. The range midpoint is an arithmetic planning value. Site-specific quotations and lease terms can differ materially. [Independent concept estimates](https://coffeeshopstartups.com/wp-content/uploads/2022/07/The-Cost-of-Starting-a-Coffee-Shop-Special-Insert-2022.pdf#page=3) · [Franchise investment](https://franchising.scooterscoffee.com/coffee-franchise-cost/)

The regional worksheet multiplies user-provided floor area by the Austin market’s year-end 2025 base asking rent and divides by twelve. Estimated counter payroll uses the user’s monthly staff hours and the May 2023 metro mean hourly wage. These are historical proxies. Current quotes should include NNN expenses and employer on-costs. The independent opening worksheet separates recurring expenses, reserve months, opening costs and contingency. Missing values remain unknown until the user enters an assumption. [Austin retail rent, p. 30](https://excelcres.com/wp-content/uploads/2026/02/2026-Outlook-Market-Report-Mainfile.pdf#page=30) · [BLS metro wages](https://www.bls.gov/oes/2023/May/oes_12420.htm)

## Refresh and deployment

After running the existing regional extracts, run the following from the repository root. The Python environment must contain the pinned packages in scripts/requirements.txt and have access to the Overture STAC catalog.

```bash
.venv/bin/python scripts/discovery_buildings.py
npx tsx scripts/discovery-peers.ts
npm test
npm run build
npm start -- --hostname 127.0.0.1 --port 43170
```

Publish the data directory together with the app. For a linked Vercel project, run `npx vercel deploy --prod` from this directory. The Next configuration includes discovery datasets in function traces. No Overture download or paid service is needed per web request.

Shared URLs restore city, release, geometry, radius, selected opportunity and building. Saved and compared local plans also restore their budget, business model and itemized cost assumptions. Independent low, base and high scenarios use user-entered quotes. An incomplete scenario shows which costs need inputs. Saved and compared opportunities live in the current browser. Use the JSON report to preserve financial inputs and full geographic evidence.

## Measured performance

The one-mile benchmark issued 25 warm discoveries at each published study center, including peer selection, geographic joins and building retrieval. Browser tests and a preview build ran concurrently. Timings exclude network and rendering.

| City | First call | Warm median | Warm p95 |
| --- | ---: | ---: | ---: |
| Austin | 3.02 s | 134 ms | 158 ms |
| Round Rock | 1.37 s | 26 ms | 150 ms |
| Georgetown | 0.55 s | 19 ms | 30 ms |

[Desktop screenshot](screenshots/discovery.png) · [Mobile screenshot](screenshots/discovery-mobile.png)

## Verification

The release passed 20 TypeScript tests, three Python tests, six Playwright journeys, lint and the production build. The pin invariant covers all 439 screened structures across the three cities. The discovery journey inspects a building, opens its cost estimate, saves the opportunity and exports the report. A generated PDF included the market evidence, financial scenario and due diligence sections.

## National city-level screening

The national workspace uses the November 2026 Overture Places release and original 2024 Census locality polygons. The extraction counts open or unknown-status mapped establishments and fifteen mapped business categories for each matching locality. Overlapping towns and incorporated places can have overlapping counts. A city total is specific to that boundary. County employer statistics are displayed as a separate source with a different year and coverage.

National discovery compares coffee shops and bakeries among localities of the same geographic type. Peer background establishment counts must fall between two-thirds and one-and-a-half times the target count. Both localities need at least 30 places and 70% classification coverage. Cosine similarity uses square-root counts across the non-food business categories and must reach 0.80. The nine closest eligible peers come from distinct counties outside the target county. A result requires at least three peers, median expected count of at least one, and a lower quartile above the observed count. These citywide comparisons complement the radius-based regional study.
