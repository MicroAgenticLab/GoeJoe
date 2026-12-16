# Regional performance measurements

These timings use the bundled 71,782-place Austin extract, 51,258 address points, 261,138 building records and 71,025 road segments. Measurements ran locally on an Intel Core i7-10510U with Node.js 24.21.0. They measure the analytical engine in one process. Network transfer, browser rendering and hosting cold starts are additional costs.

| Workload | Runs | Median | 95th percentile |
| --- | ---: | ---: | ---: |
| First five-mile bakery ranking, including reference snapshot load | 1 | 64.9 ms | — |
| Five-mile bakery ranking, warm | 25 | 0.4 ms | 0.8 ms |
| First one-mile point analysis, including raw data validation and spatial index construction | 1 | 1,292.9 ms | — |
| One-mile point analysis, warm | 25 | 21.2 ms | 28.9 ms |
| Five-mile point analysis, warm | 10 | 86.0 ms | 158.3 ms |

Reproduce with `npx tsx scripts/benchmark.ts`. The point benchmark uses longitude −97.7405, latitude 30.272. Single-run figures indicate observed startup cost and are not latency guarantees.

An earlier on-demand five-mile bakery discovery request took 10.14 seconds while a browser test was running. GeoIntel now prepares 75 category/radius reference distributions before deployment. Changing weights reuses the same raw metrics. Selecting an arbitrary point still measures its surroundings dynamically using the spatial index.
