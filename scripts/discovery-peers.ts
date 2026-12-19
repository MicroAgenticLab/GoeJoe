import { writeFileSync, renameSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { availableCities, withCity } from "../lib/region";
import {
  fingerprint,
  settings,
  type Fingerprint,
} from "../lib/discovery/market";
import { radii } from "../lib/model";
const regions: Fingerprint[] = [];
const cities = availableCities();
for (const c of cities)
  withCity(c.id, () => {
    const [w, s, e, n] = c.bounds;
    for (const radius of radii) {
      const step = Math.max(0.45, radius * 1.609344) / 111.195;
      for (let y = s + step / 2; y < n; y += step)
        for (
          let x = w + step / 2;
          x < e;
          x += step / Math.cos((y * Math.PI) / 180)
        ) {
          const f = fingerprint({ point: [x, y], radius });
          if (f.total >= settings.minBusinesses) regions.push(f);
        }
    }
  });
if (new Set(cities.map((c) => c.release)).size !== 1)
  throw Error("Peer libraries require a common release");
const file = "data/discovery-peers.json.gz";
writeFileSync(
  file + ".tmp",
  gzipSync(
    JSON.stringify({
      release: cities[0].release,
      schema: settings.schema,
      regions,
    }),
  ),
);
renameSync(file + ".tmp", file);
console.log(regions.length, "reference areas");
