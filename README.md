# <a href="https://geojeo.vercel.app/"><img src="app/icon.svg" width="32" height="32" alt=""> GeoJeo</a>

GeoJeo helps entrepreneurs shortlist U.S. markets and potential business sites. Start with a city, compare the local business mix with peer areas, then inspect the evidence behind a ranked opportunity. A gap in mapped businesses can guide field research. Customer demand, lease terms and building availability still need local verification.

[Live demo](https://geojeo.vercel.app/) · [Reviewer walkthrough and expected results](docs/reviewer-guide.md)

Powered by [GracePoint Solutions](https://www.gracepointsolutions.io/).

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

## Technical decisions and trade-offs

- Next.js serves versioned Overture and Census snapshots. Local analysis needs no database or API keys. A snapshot makes comparisons reproducible and predates subsequent openings and closures.
- Nationwide screening compares city limits and a separate 5 km exterior band. County employer statistics use their own geography and denominator. Central Austin, Round Rock and Georgetown also support detailed building screening and simulation.
- MapLibre loads visible tiles on demand. Regional models ship with the app. Nationwide street maps and contextual details depend on external tile services. Saved plans stay in the current browser.

## Intentionally excluded

GeoJeo does not predict revenue or foot traffic, confirm vacancies or zoning, or provide live lease quotes. Accounts and cross-device synchronization are outside its scope.

[Architecture](docs/architecture.md) · [Scoring](docs/methodology.md) · [Discovery and cost assumptions](docs/discovery.md) · [Data regeneration](docs/data-regeneration.md) · [Attribution and licenses](public/licenses/NOTICE.txt)
