import { cellToLatLng, latLngToCell, polygonToCells } from "h3-js";
import inside from "@turf/boolean-point-in-polygon";
import {
  commercialRoots,
  role,
  categories,
  partnerImportance,
  matches,
} from "@/config/categories";
import { siteAnchors } from "./site-anchors";
import { currentCity } from "./region";
import { dataset } from "./data";
import { publishedRows } from "./reference-data";
import { distance, segmentDistance, withinBounds } from "./spatial";
import { percentile, rank, total } from "./scoring";
import type {
  XY,
  AnalysisLocation,
  Metrics,
  Result,
  Payload,
  Place,
} from "./model";
const kmPerMile = 1.609344;
const roles = new Map<string, WeakMap<Place, string>>();
function classify(p: Place, category: string) {
  let map = roles.get(category);
  if (!map) {
    map = new WeakMap();
    roles.set(category, map);
  }
  let r = map.get(p);
  if (!r) {
    r = role(p, category);
    map.set(p, r);
  }
  return r;
}
const active = (p: Place) => commercialRoots.has(p.tags[0]);
const cellCache = new WeakMap<Place, string>();
function cellFor(p: Place) {
  let key = cellCache.get(p);
  if (!key) {
    key = latLngToCell(p.y, p.x, 9);
    cellCache.set(p, key);
  }
  return key;
}
export type Overlay = {
  added: Place[];
  removed: Set<string>;
  buildings: { point: XY; count: number; footprint: number }[];
  affected: XY[];
};
function measure(
  point: XY,
  category: string,
  radius: number,
  detail = false,
  overlay?: Overlay,
) {
  const db = dataset(),
    km = radius * kmPerMile,
    area = Math.PI * km ** 2,
    original = db.points.query(point, km);
  const near = overlay
    ? original
        .filter((row) => !overlay.removed.has(row.value.id))
        .concat(
          overlay.added.flatMap((value) => {
            const d = distance(point, [value.x, value.y]);
            return d <= km ? [{ value, d }] : [];
          }),
        )
    : original;
  let competitors = 0,
    partners = 0,
    commercial = 0,
    nearest = Infinity,
    partnerNearest = Infinity,
    partnerWeight = 0,
    facilities = 0;
  const diversity = new Set<string>(),
    partnerCats = new Set<string>(),
    quadrants = [0, 0, 0, 0],
    clusters = new Map<string, number>();
  let street = "",
    streetDistance = Infinity,
    classified = 0,
    withConfidence = 0;
  const commercialCells = new Map<string, number>();
  const nearby: Payload["nearby"] = [];
  for (const { value: p, d } of near) {
    const r = classify(p, category);
    if (p.category) classified++;
    if (p.confidence !== undefined) withConfidence++;
    if (active(p)) {
      const id = cellFor(p);
      commercialCells.set(id, (commercialCells.get(id) ?? 0) + 1);
    }
    if (active(p) && r !== "Competitor") {
      commercial++;
      if (p.category) diversity.add(p.category);
    }
    if (r === "Competitor") {
      competitors++;
      nearest = Math.min(nearest, d);
      quadrants[(p.x >= point[0] ? 1 : 0) + (p.y >= point[1] ? 2 : 0)]++;
      const cell = cellFor(p);
      clusters.set(cell, (clusters.get(cell) ?? 0) + 1);
    }
    if (r === "Complementary") {
      partners++;
      partnerNearest = Math.min(partnerNearest, d);
      partnerWeight +=
        (Object.keys(partnerImportance).length
          ? Math.max(
              ...categories[category].partners
                .filter((k) => matches(p, k))
                .map((k) => partnerImportance[k] ?? 1),
            )
          : 1) /
        (1 + d / km);
      if (p.category) partnerCats.add(p.category);
    }
    if (
      ["parking", "parking_lot", "bus_station", "train_station"].includes(
        p.category || "",
      )
    )
      facilities++;
    if (d < streetDistance && p.address?.freeform) {
      streetDistance = d;
      street = p.address.freeform
        .replace(/^\d+[A-Za-z-]*\s+/, "")
        .split(/[,#]|\s+(?:ste|suite|apt|unit)\b/i)[0];
    }
    if (detail && r !== "Other")
      nearby.push({ place: p, distance: d, role: r });
  }
  let buildings = 0,
    footprint = 0,
    roadKm = 0;
  for (const { value: v } of db.infrastructure.query(point, km)) {
    buildings += v[2];
    footprint += v[3];
    roadKm += v[4];
  }
  for (const edit of overlay?.buildings ?? []) {
    if (distance(point, edit.point) <= km) {
      buildings += edit.count;
      footprint += edit.footprint * edit.count;
    }
  }
  let majorDistance = Infinity,
    roadName: string | null = null;
  const dy = km / 110,
    dx = dy / Math.cos(((Math.abs(point[1]) + dy) * Math.PI) / 180);
  for (const {
    segment: [a, b, c, d, name],
  } of db.roads.search({
    minX: point[0] - dx,
    minY: point[1] - dy,
    maxX: point[0] + dx,
    maxY: point[1] + dy,
  })) {
    const dist = segmentDistance(point, [a, b], [c, d]);
    if (dist <= km && dist < majorDistance) {
      majorDistance = dist;
      roadName = name;
    }
  }
  const dense = [...commercialCells.entries()].filter(
    ([, count]) => count >= 5,
  );
  const clusterDistance = dense.length
    ? Math.min(
        ...dense.map(([key]) => {
          const [y, x] = cellToLatLng(key);
          return distance(point, [x, y]);
        }),
      )
    : null;
  const m: Metrics = {
    classifiedShare: near.length ? classified / near.length : null,
    confidenceShare: near.length ? withConfidence / near.length : null,
    commercialClusterDistance: clusterDistance,
    commercialConcentration: commercialCells.size
      ? Math.max(...commercialCells.values()) / (commercial + competitors || 1)
      : 0,
    total: commercial + competitors,
    competitors,
    partners,
    diversity: diversity.size,
    partnerDiversity: partnerCats.size,
    nearest: isFinite(nearest) ? nearest : null,
    partnerNearest: isFinite(partnerNearest) ? partnerNearest : null,
    buildings,
    coverage: footprint / (area * 1e6),
    roadDensity: roadKm / area,
    majorDistance: isFinite(majorDistance) ? majorDistance : null,
    roadName,
    density: (commercial + competitors) / area,
    competitorDensity: competitors / area,
    buildingDensity: buildings / area,
    partnerDensity: partners / area,
    facilities,
    quadrants,
    clusterCount: [...clusters.values()].filter((n) => n >= 3).length,
    raw: [
      -competitors / area,
      Math.log1p(partnerWeight / area) + 0.4 * Math.log1p(partnerCats.size),
      Math.log1p(commercial / area) + 0.4 * Math.log1p(diversity.size),
      db.hasInfrastructure
        ? Math.log1p(buildings / area) + Math.log1p(footprint / area / 10000)
        : null,
      db.hasInfrastructure && db.hasMajor
        ? Math.log1p(roadKm / area) +
          (isFinite(majorDistance) ? 1 / (1 + majorDistance) : 0)
        : null,
    ],
  };
  const eligible =
    m.total >= 12 &&
    (!db.hasInfrastructure || buildings > 0) &&
    withinBounds(point, db.meta.bounds) &&
    !inside(point, db.excluded);
  const neighborhood = db.areas.features.find(
    (f) =>
      (!f.properties?.kind ||
        ["neighborhood", "microhood"].includes(f.properties.kind)) &&
      inside(point, f),
  )?.properties?.name;
  const name =
    neighborhood ?? (street || point.map((n) => n.toFixed(3)).join(", "));
  const result: Result = {
    id: point.join(","),
    point,
    name,
    metrics: m,
    eligible,
    quality: !eligible
      ? "Insufficient coverage"
      : m.raw.includes(null)
        ? "Partial infrastructure coverage · weights adjusted"
        : "Five indicators available",
    score: null,
    components: [],
  };
  return { result, nearby: nearby.sort((a, b) => a.distance - b.distance) };
}
function studyCells() {
  const [w, s, e, n] = dataset().meta.bounds;
  return polygonToCells(
    [
      [
        [w, s],
        [e, s],
        [e, n],
        [w, n],
        [w, s],
      ],
    ],
    8,
    true,
  );
}
export function buildReference(category: string, radius: number) {
  return studyCells()
    .map((id) => {
      const [y, x] = cellToLatLng(id);
      return { ...measure([x, y], category, radius).result, id };
    })
    .filter((r) => r.eligible);
}
const references = new Map<string, { rows: Result[]; samples: number[][] }>();
function reference(category: string, radius: number) {
  const key = currentCity().id + ":" + category + radius;
  let saved = references.get(key);
  if (saved) return saved;
  const rows =
    publishedRows(category, radius) ?? buildReference(category, radius);
  const samples = Array.from({ length: 5 }, (_, i) =>
    rows.flatMap((r) => r.metrics.raw[i] ?? []).sort((a, b) => a - b),
  );
  saved = { rows, samples };
  if (references.size >= 12) references.delete(references.keys().next().value!);
  references.set(key, saved);
  return saved;
}
// Cache exact building measurements across weight changes and scenario comparisons.
const siteMetrics = new Map<string, Map<string, Result>>();
export function analyze(
  category: string,
  radius: number,
  weights: number[],
  locations: AnalysisLocation[] = [],
  polygon: XY[] = [],
  overlay?: Overlay,
  referenceCategory = category,
): Payload {
  const { rows } = reference(category, radius);
  const { samples } = reference(referenceCategory, radius);
  function scored(r: Result) {
    const components = r.metrics.raw.map((v, i) =>
      v === null || !r.eligible ? null : percentile(samples[i], v),
    );
    return { ...r, score: total(components, weights), components };
  }
  const polygonFilter =
    polygon.length >= 3
      ? { type: "Polygon" as const, coordinates: [[...polygon, polygon[0]]] }
      : null;
  const all = rows
    .filter((r) => !polygonFilter || inside(r.point, polygonFilter))
    .map((r) => {
      if (
        !overlay?.affected.some(
          (p) => distance(p, r.point) <= radius * kmPerMile,
        )
      )
        return scored(r);
      return scored({
        ...measure(r.point, category, radius, false, overlay).result,
        id: r.id,
        name: r.name,
      });
    });
  if (overlay?.affected.length) {
    const indexed = new Set(rows.map((r) => r.id));
    for (const id of studyCells()) {
      if (indexed.has(id)) continue;
      const [lat, lng] = cellToLatLng(id);
      const point: XY = [lng, lat];
      if (
        !overlay.affected.some((p) => distance(p, point) <= radius * kmPerMile)
      )
        continue;
      const result = measure(point, category, radius, false, overlay).result;
      if (result.eligible) all.push(scored({ ...result, id }));
    }
  }
  const sites = siteAnchors(currentCity().id);
  const cacheKey = currentCity().id + ":" + category + ":" + radius;
  let baseline = siteMetrics.get(cacheKey);
  if (!baseline) {
    baseline = new Map();
    if (siteMetrics.size >= 12)
      siteMetrics.delete(siteMetrics.keys().next().value!);
    siteMetrics.set(cacheKey, baseline);
  }
  const candidates = Object.entries(sites?.study ?? {}).flatMap(
    ([id, matches]) => {
      const anchor = sites?.anchors[matches[category]];
      if (!anchor) return [];
      const [x, y, roof, buildingId] = anchor;
      const point: XY = [x, y];
      if (polygonFilter && !inside(point, polygonFilter)) return [];
      let result = baseline.get(id);
      if (
        overlay?.affected.some((p) => distance(p, point) <= radius * kmPerMile)
      ) {
        result = measure(point, category, radius, false, overlay).result;
      } else if (!result) {
        result = measure(point, category, radius).result;
        baseline.set(id, result);
      }
      return [scored({ ...result, id, roof, buildingId })];
    },
  );
  const zones = rank(candidates, Math.max(1.15, radius * 0.65));
  const nearby: Payload["nearby"] = [];
  const selected = locations.map((loc, i) => {
    const item = measure(loc.point, category, radius, i === 0, overlay);
    if (i === 0)
      nearby.push(
        ...["Competitor", "Complementary"].flatMap((role) =>
          item.nearby.filter((x) => x.role === role).slice(0, 50),
        ),
      );
    return scored({ ...item.result, name: loc.name || item.result.name });
  });
  return {
    zones,
    selected,
    eligible: all.filter((r) => r.eligible).length,
    cells: all.flatMap((r) =>
      r.score === null ? [] : [{ point: r.point, id: r.id, score: r.score }],
    ),
    nearby,
  };
}
export function search(q: string) {
  const query = q.toLowerCase().trim(),
    db = dataset();
  const places = db.places
    .filter(
      (p) =>
        withinBounds([p.x, p.y], db.meta.bounds) &&
        (p.name?.toLowerCase().includes(query) ||
          p.address?.freeform?.toLowerCase().includes(query)),
    )
    .slice(0, 10);
  const addresses = db.addresses
    .filter((a) => a[3].toLowerCase().includes(query))
    .slice(0, 5)
    .map(([id, x, y, name, postcode, sources]) => ({
      id,
      x,
      y,
      name,
      sources,
      tags: [],
      addressOnly: true,
      address: { freeform: name, postcode },
    }));
  return /^\d/.test(query)
    ? [...addresses, ...places].slice(0, 10)
    : [...places, ...addresses].slice(0, 10);
}
export function markers(category: string) {
  const db = dataset();
  return db.places
    .filter(
      (p) =>
        withinBounds([p.x, p.y], db.meta.bounds) ||
        classify(p, category) !== "Other",
    )
    .map((p) => ({
      id: p.id,
      x: p.x,
      y: p.y,
      r: classify(p, category),
      commercial: active(p),
    }));
}
export { distance };
