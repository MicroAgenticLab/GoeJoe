import { readFileSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import path from "node:path";
import GeoJSONVT from "geojson-vt";
import vtpbf from "vt-pbf";
for (const city of JSON.parse(readFileSync("config/cities.json", "utf8"))) {
  const root = path.join("public/data", city.directory);
  if (!existsSync(path.join(root, "manifest.json"))) continue;
  const meta = JSON.parse(
    readFileSync(path.join(root, "manifest.json"), "utf8"),
  );
  const revision = ["roads", "context", "buildings"]
    .map((k) => meta.assets[k].split(".")[1])
    .join("-");
  const tileRoot = path.join("public", "tiles", revision);
  if (!existsSync(path.join(tileRoot, "ready"))) {
    const index = (key) =>
      new GeoJSONVT(
        JSON.parse(
          gunzipSync(
            readFileSync(path.join(root, meta.assets[key])),
          ).toString(),
        ),
        { maxZoom: 14, indexMaxZoom: 10, tolerance: 3, buffer: 64 },
      );
    const groups = {
      base: { roads: index("roads"), context: index("context") },
      buildings: { buildings: index("buildings") },
    };
    const [w, s, e, n] = meta.bounds;
    const x = (lng, z) => Math.floor(((lng + 180) / 360) * 2 ** z);
    const y = (lat, z) =>
      Math.floor(
        ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) *
          2 ** z,
      );
    for (const [group, layers] of Object.entries(groups)) {
      for (let z = 10; z <= 14; z++) {
        for (let col = x(w - 0.1, z); col <= x(e + 0.1, z); col++) {
          const dir = path.join(tileRoot, group, String(z), String(col));
          mkdirSync(dir, { recursive: true });
          for (let row = y(n + 0.08, z); row <= y(s - 0.08, z); row++) {
            const tile = {};
            for (const [name, layer] of Object.entries(layers)) {
              const data = layer.getTile(z, col, row);
              if (data?.features.length) tile[name] = data;
            }
            writeFileSync(
              path.join(dir, row + ".pbf"),
              vtpbf.fromGeojsonVt(tile, { version: 2 }),
            );
          }
        }
      }
    }
    writeFileSync(path.join(tileRoot, "ready"), "1");
    console.log("Prepared local vector tiles for " + meta.city);
  }
}
