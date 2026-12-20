import { siteAnchors } from "@/lib/site-anchors";
import inside from "@turf/boolean-point-in-polygon";
import type { Feature, Polygon, MultiPolygon } from "geojson";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import { expect, it } from "vitest";
import models from "@/config/building-models.json";
import regions from "@/config/cities.json";
for (const [id, manifest] of Object.entries(models)) {
  it(
    "decodes the " +
      id +
      " center tile with valid Overture identifiers and extrusion elevations",
    () => {
      const [lng, lat] = regions.find((c) => c.id === id)!.center;
      const x = Math.floor(((lng + 180) / 360) * 2 ** 14),
        y = Math.floor(
          ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) *
            2 ** 14,
        );
      const bytes = gunzipSync(
        readFileSync(
          "public/city-models/" +
            id +
            "/" +
            manifest.revision +
            "/" +
            x +
            "/" +
            y +
            ".pbf",
        ),
      );
      const layer = new VectorTile(new PbfReader(bytes)).layers.structures;
      expect(layer.length).toBeGreaterThan(0);
      for (let i = 0; i < layer.length; i++) {
        const f = layer.feature(i);
        expect(f.type).toBe(3);
        expect(f.properties.parent).toMatch(/^[0-9a-f-]{36}$/);
        expect(f.properties.top_m).toBeCloseTo(
          Number(f.properties.base_m) + Number(f.properties.span_m),
          3,
        );
        expect(["mapped", "estimated", "illustrative"]).toContain(
          f.properties.method,
        );
        if (f.properties.method === "estimated")
          expect(f.properties.span_m).toBeCloseTo(
            3.2 * Number(f.properties.floors),
            3,
          );
      }
      expect(manifest.parts).toBeGreaterThan(0);
    },
  );
}

for (const [city, model] of Object.entries(models)) {
  it(
    "places numbered " + city + " sites inside their rendered building roofs",
    () => {
      const sites = siteAnchors(city)!;
      for (const bucket of [sites.municipal, sites.outskirts, sites.study]) {
        const index = Object.values(bucket).find(
          (cell) => cell.coffee_shop !== undefined,
        )!.coffee_shop;
        const [lng, lat, roof, id] = sites.anchors[index];
        const x = Math.floor(((lng + 180) / 360) * 2 ** 14);
        const y = Math.floor(
          ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) *
            2 ** 14,
        );
        const bytes = gunzipSync(
          readFileSync(
            `public/city-models/${city}/${model.revision}/${x}/${y}.pbf`,
          ),
        );
        const layer = new VectorTile(new PbfReader(bytes)).layers.structures;
        const match = Array.from({ length: layer.length }, (_, i) =>
          layer.feature(i),
        ).find(
          (f) =>
            f.properties.parent === id &&
            Math.abs(Number(f.properties.top_m) - roof) < 0.01 &&
            inside(
              [lng, lat],
              f.toGeoJSON(x, y, 14) as Feature<Polygon | MultiPolygon>,
            ),
        );
        expect(match).toBeDefined();
      }
    },
  );
}
