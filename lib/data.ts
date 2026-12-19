import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { z } from "zod";
import type {
  Feature,
  FeatureCollection,
  Polygon,
  MultiPolygon,
} from "geojson";
import RBush from "rbush";
import { placeSchema, type DatasetMetadata } from "./model";
import { PointIndex } from "./spatial";
import { currentCity, cityRoot } from "./region";
const manifestSchema = z.object({
  city: z.string().min(1),
  release: z.string().regex(/^\d{4}-\d{2}-\d{2}\.\d+$/),
  extracted: z.iso.date(),
  bounds: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  bufferKm: z.number().min(8.05),
  counts: z.record(z.string(), z.number().int().nonnegative()),
  assets: z.record(
    z.string(),
    z.string().regex(/^[a-z]+\.[0-9a-f]{12}\.json\.gz$/),
  ),
});
export const metadata = (): DatasetMetadata =>
  manifestSchema.parse(
    JSON.parse(readFileSync(path.join(cityRoot(), "manifest.json"), "utf8")),
  );
export function asset(name: string) {
  const file = metadata().assets[name];
  if (!file || path.basename(file) !== file) throw Error("Invalid manifest");
  return JSON.parse(
    gunzipSync(readFileSync(path.join(cityRoot(), file))).toString(),
  );
}
function load() {
  const places = z
    .array(placeSchema)
    .parse(asset("places"))
    .filter((p) => !p.status?.includes("closed"));
  const meta = metadata();
  const available = (key: string) =>
    Boolean(
      meta.assets[key] && existsSync(path.join(cityRoot(), meta.assets[key])),
    );
  const hasInfrastructure = available("infrastructure"),
    hasMajor = available("major");
  const addresses = available("addresses")
    ? z
        .array(
          z.tuple([
            z.string(),
            z.number(),
            z.number(),
            z.string(),
            z.string().nullable(),
            z.array(z.string()),
          ]),
        )
        .parse(asset("addresses"))
    : [];
  const bins = z
    .array(
      z.tuple([
        z.number(),
        z.number(),
        z.number().nonnegative(),
        z.number().nonnegative(),
        z.number().nonnegative(),
      ]),
    )
    .parse(hasInfrastructure ? asset("infrastructure") : []);
  const segments = z
    .array(
      z.tuple([
        z.number(),
        z.number(),
        z.number(),
        z.number(),
        z.string().nullable(),
      ]),
    )
    .parse(hasMajor ? asset("major") : []);
  const roads = new RBush<{
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    segment: (typeof segments)[number];
  }>();
  roads.load(
    segments.map((segment) => ({
      minX: Math.min(segment[0], segment[2]),
      minY: Math.min(segment[1], segment[3]),
      maxX: Math.max(segment[0], segment[2]),
      maxY: Math.max(segment[1], segment[3]),
      segment,
    })),
  );
  return {
    meta,
    hasInfrastructure,
    hasMajor,
    addresses,
    places,
    points: new PointIndex(places, (p) => [p.x, p.y]),
    infrastructure: new PointIndex(bins, (v) => [v[0], v[1]]),
    roads,
    areas: (existsSync(path.join(cityRoot(), "neighborhoods.json"))
      ? JSON.parse(
          readFileSync(path.join(cityRoot(), "neighborhoods.json"), "utf8"),
        )
      : asset("boundaries")) as FeatureCollection<Polygon | MultiPolygon>,
    excluded: asset("exclusions") as Feature<MultiPolygon | Polygon>,
  };
}
const indexes = new Map<string, ReturnType<typeof load>>();
export function dataset() {
  const id = currentCity().id;
  let cached = indexes.get(id);
  if (!cached) {
    cached = load();
    if (indexes.size >= 2) indexes.delete(indexes.keys().next().value!);
    indexes.set(id, cached);
  }
  return cached;
}
