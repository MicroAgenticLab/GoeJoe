import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { join } from "node:path";
import inside from "@turf/boolean-point-in-polygon";
import type { Polygon, MultiPolygon } from "geojson";
import { categories, matches } from "@/config/categories";
import { dataset, metadata } from "@/lib/data";
import { currentCity } from "@/lib/region";
import { distance } from "@/lib/spatial";
import type { Place, XY } from "@/lib/model";

export const concepts = ["coffee_shop", "bakery"] as const;
export type Concept = (typeof concepts)[number];
const sectors = [
  "food_and_drink",
  "shopping",
  "health_care",
  "services_and_business",
  "financial_service",
  "arts_and_entertainment",
  "lodging",
  "lifestyle_services",
  "education",
  "automotive",
  "industrial",
  "sports_and_recreation",
];
export type Area = { point: XY; radius: number; polygon?: XY[] };
export type Structure = {
  id: string;
  point: XY;
  geometry: Polygon | MultiPolygon;
  area: number;
  floors: number | null;
  kind: string | null;
  subtype: string | null;
  address: string | null;
  foodEvidence: string[];
  occupants: { id: string; name: string | null; category: string | null }[];
};
export function areaShape(area: Area) {
  const ring = area.polygon;
  if (!ring?.length) return null;
  return { type: "Polygon" as const, coordinates: [[...ring, ring[0]]] };
}
function sample(area: Area) {
  const db = dataset(),
    shape = areaShape(area);
  const reach = shape
    ? Math.max(...area.polygon!.map((p) => distance(area.point, p)))
    : area.radius * 1.609344;
  const keep = (p: XY) => !shape || inside(p, shape);
  const km2 = shape
    ? (Math.abs(
        area.polygon!.reduce((sum, p, i, ring) => {
          const q = ring[(i + 1) % ring.length];
          return (
            sum +
            (p[0] - area.point[0]) * (q[1] - area.point[1]) -
            (q[0] - area.point[0]) * (p[1] - area.point[1])
          );
        }, 0),
      ) *
        111.195 ** 2 *
        Math.cos((area.point[1] * Math.PI) / 180)) /
      2
    : Math.PI * reach ** 2;
  const places = db.points
    .query(area.point, reach)
    .map((i) => i.value)
    .filter((p) => keep([p.x, p.y]));
  const bins = db.infrastructure
    .query(area.point, reach)
    .map((i) => i.value)
    .filter((b) => keep([b[0], b[1]]));
  const infrastructure = bins.reduce(
    (a, b) => a.map((v, i) => v + b[i + 2]),
    [0, 0, 0],
  );
  return { places, km2, infrastructure, reach };
}
function distribution(places: Place[]) {
  const counts = Array<number>(sectors.length + 1).fill(0);
  for (const p of places) {
    const index = sectors.findIndex((s) => matches(p, s));
    counts[index < 0 ? sectors.length : index]++;
  }
  return counts;
}
export function fingerprint(area: Area, s = sample(area)) {
  const { places, km2, infrastructure } = s;
  const conceptFeatures = Object.fromEntries(
    concepts.map((c) => {
      const background = places.filter((p) => !matches(p, c));
      return [
        c,
        {
          observed: places.length - background.length,
          counts: distribution(background),
        },
      ];
    }),
  ) as Record<Concept, { observed: number; counts: number[] }>;
  const counts = distribution(places);
  return {
    city: currentCity().id,
    point: area.point,
    km2,
    radius: area.radius,
    total: places.length,
    classified:
      places.filter((p) => p.category).length / Math.max(1, places.length),
    diversity: new Set(places.map((p) => p.category).filter(Boolean)).size,
    sectors: Object.fromEntries(
      [...sectors, "other"].map((s, i) => [s, counts[i]]),
    ),
    geography: dataset().hasInfrastructure
      ? infrastructure.map((n) => n / km2)
      : null,
    conceptFeatures,
  };
}
export type Fingerprint = ReturnType<typeof fingerprint>;
export const settings = {
  schema: "market-dna-1",
  minBusinesses: 12,
  minPeers: 3,
  minSimilarity: 0.78,
  maxPeers: 9,
  minClassified: 0.7,
};
function eligible(f: Fingerprint) {
  return (
    f.total >= settings.minBusinesses && f.classified >= settings.minClassified
  );
}
export function similarity(a: Fingerprint, b: Fingerprint, c: Concept) {
  const x = a.conceptFeatures[c].counts.map(Math.sqrt),
    y = b.conceptFeatures[c].counts.map(Math.sqrt);
  const norm = Math.hypot(...x) * Math.hypot(...y);
  if (!norm) return 0;
  const cosine = x.reduce((sum, v, i) => sum + v * y[i], 0) / norm;
  const density = (f: Fingerprint) =>
    Math.log1p((f.total - f.conceptFeatures[c].observed) / f.km2);
  const proximity = (v: number, w: number) => 1 / (1 + Math.abs(v - w));
  const commercial = 0.75 * cosine + 0.25 * proximity(density(a), density(b));
  if (!a.geography || !b.geography) return commercial;
  const geo =
    a.geography.reduce(
      (s, v, i) => s + proximity(Math.log1p(v), Math.log1p(b.geography![i])),
      0,
    ) / 3;
  return 0.8 * commercial + 0.2 * geo;
}
export function quantile(values: number[], q: number) {
  const sorted = [...values].sort((a, b) => a - b),
    i = (sorted.length - 1) * q;
  return (
    sorted[Math.floor(i)] +
    (sorted[Math.ceil(i)] - sorted[Math.floor(i)]) * (i % 1)
  );
}
function read<T>(file: string): T {
  return JSON.parse(
    gunzipSync(readFileSync(join(process.cwd(), "data", file))).toString(),
  );
}
const libraries = new Map<string, Fingerprint[]>();
const buildingCache = new Map<string, Structure[]>();
export function discover(area: Area) {
  const s = sample(area),
    target = fingerprint(area, s),
    meta = metadata(),
    city = currentCity().id;
  let library = libraries.get(meta.release);
  if (!library) {
    const snapshot = read<{
      schema: string;
      release: string;
      regions: Fingerprint[];
    }>("discovery-peers.json.gz");
    if (
      snapshot.release !== meta.release ||
      snapshot.schema !== settings.schema
    )
      throw Error("Incompatible peer snapshot");
    library = snapshot.regions;
    libraries.set(meta.release, library);
  }
  let structures = buildingCache.get(city);
  if (!structures) {
    const snapshot = read<{ release: string; buildings: Structure[] }>(
      city + "/discovery-buildings.json.gz",
    );
    if (snapshot.release !== meta.release)
      throw Error("Incompatible structure snapshot");
    structures = snapshot.buildings;
    buildingCache.set(city, structures);
  }
  const shape = areaShape(area);
  const buildings = structures
    .filter((b) =>
      shape ? inside(b.point, shape) : distance(b.point, area.point) <= s.reach,
    )
    .sort(
      (a, b) => distance(a.point, area.point) - distance(b.point, area.point),
    );
  const opportunities = concepts
    .flatMap((category) => {
      if (!eligible(target)) return [];
      const ordered = library!
        .filter(
          (p) =>
            eligible(p) &&
            Math.abs(p.km2 - target.km2) / target.km2 < 0.25 &&
            distance(target.point, p.point) >= s.reach + p.radius * 1.609344,
        )
        .map((p) => ({ p, score: similarity(target, p, category) }))
        .filter((p) => p.score >= settings.minSimilarity)
        .sort((a, b) => b.score - a.score);
      const peers: typeof ordered = [];
      for (const peer of ordered) {
        if (
          peers.some(
            (other) =>
              distance(peer.p.point, other.p.point) <
              (peer.p.radius + other.p.radius) * 1.609344,
          )
        )
          continue;
        peers.push(peer);
        if (peers.length === settings.maxPeers) break;
      }
      if (peers.length < settings.minPeers) return [];
      const observed = target.conceptFeatures[category].observed;
      const expectedCounts = peers.map(
        ({ p }) =>
          (p.conceptFeatures[category].observed * (target.total - observed)) /
          Math.max(1, p.total - p.conceptFeatures[category].observed),
      );
      const expected = quantile(expectedCounts, 0.5),
        lower = quantile(expectedCounts, 0.25),
        upper = quantile(expectedCounts, 0.75);
      if (expected < 1 || lower <= observed) return [];
      const gap = (expected - observed) / expected;
      const points = s.places.flatMap((p) => {
        const role = matches(p, category)
          ? "Competitor"
          : categories[category].partners.some((t) => matches(p, t))
            ? "Complementary"
            : null;
        return role
          ? [{ id: p.id, point: [p.x, p.y] as XY, name: p.name, role }]
          : [];
      });
      const evidence = {
        gap,
        similarity: quantile(
          peers.map((p) => p.score),
          0.5,
        ),
        complements:
          points.filter((p) => p.role === "Complementary").length /
          Math.max(1, target.total),
        classified: target.classified,
      };
      return [
        {
          evidence,
          category,
          label: categories[category].label,
          observed,
          expected,
          lower,
          upper,
          gap,
          points,
          peers: peers.map(({ p, score }, index) => ({
            normalized: expectedCounts[index],
            km2: p.km2,
            geography: p.geography,
            city: p.city,
            point: p.point,
            total: p.total,
            count: p.conceptFeatures[category].observed,
            score,
            radius: p.radius,
            classified: p.classified,
            sectors: p.sectors,
          })),
          score:
            0.55 * gap +
            0.25 * evidence.similarity +
            0.1 * evidence.complements +
            0.1 * evidence.classified,
        },
      ];
    })
    .sort((a, b) => b.score - a.score);
  return {
    area,
    target,
    opportunities,
    buildingCount: buildings.length,
    buildings: buildings.slice(0, 30).map((b) => ({
      ...b,
      nearbyRoadKm: dataset().hasInfrastructure
        ? dataset()
            .infrastructure.query(b.point, 0.5)
            .reduce((sum, row) => sum + row.value[4], 0)
        : null,
    })),
    release: meta.release,
    extracted: meta.extracted,
    settings,
    analyzedAt: new Date().toISOString(),
  };
}
export type Discovery = ReturnType<typeof discover>;
