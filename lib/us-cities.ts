import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import inside from "@turf/boolean-point-in-polygon";
import { distance, withinBounds } from "./spatial";
import type { XY } from "./model";
export type USCity = {
  id: string;
  name: string;
  state: string;
  stateName: string;
  point: XY;
  county: string | null;
  geoid: string;
  kind: string;
};
type County = {
  name: string;
  total?: number;
  snack?: number;
  bakeries?: number;
  retail?: number;
  hospitality?: number;
  health?: number;
};
function read<T>(name: string): T {
  return JSON.parse(
    gunzipSync(
      readFileSync(join(process.cwd(), "data/us", name + ".json.gz")),
    ).toString(),
  );
}
let places: USCity[] | undefined, counts: Record<string, County> | undefined;
function directory() {
  return (places ??= read<USCity[]>("cities"));
}
export function usCity(id: string) {
  return directory().find((c) => c.id === id);
}
function clean(s: string) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
export function searchCities(input: string, offset = 0) {
  const query = clean(input)
      .replace(/\bnew york city\b|\bnyc\b/g, "new york")
      .replace(/\bd c\b/g, "dc"),
    words = query.split(" ").filter(Boolean);
  const score = (c: USCity) => {
    const name = clean(c.name),
      st = c.state.toLowerCase(),
      state = clean(c.stateName);
    if (!query)
      return ["austin", "round-rock", "georgetown"].includes(c.id) ? 10 : 0;
    if (query === name + " " + st || query === name + " " + state) return 10;
    if (query === name) return 9;
    if (
      !words.every((w) =>
        (name + " " + st + " " + state).split(" ").some((t) => t.startsWith(w)),
      )
    )
      return 0;
    return name.startsWith(query) ? 7 : query === state || query === st ? 4 : 5;
  };
  const list = directory()
    .map((c) => ({ c, s: score(c) }))
    .filter((row) => row.s)
    .sort(
      (a, b) =>
        b.s - a.s ||
        Number(a.c.kind !== "Place") - Number(b.c.kind !== "Place") ||
        a.c.name.localeCompare(b.c.name) ||
        a.c.state.localeCompare(b.c.state),
    );
  return {
    cities: list.slice(offset, offset + 30).map((r) => r.c),
    more: offset + 30 < list.length,
  };
}
type Boundary = [string, number[], XY[][]];
let lastState = "",
  polygons: Boundary[] = [];
let statePolygons: Boundary[] | undefined;
export function detectCity(point: XY) {
  const state = (statePolygons ??= read<Boundary[]>("states")).find(
    ([, box, rings]) =>
      withinBounds(point, box) &&
      inside(point, { type: "Polygon", coordinates: rings }),
  );
  if (!state) return null;
  const st = state[0];
  {
    if (lastState !== st) {
      polygons = read<Boundary[]>("boundaries-" + st);
      lastState = st;
    }
    const match = polygons.find(
      ([, box, rings]) =>
        withinBounds(point, box) &&
        inside(point, { type: "Polygon", coordinates: rings }),
    );
    if (match) return { city: usCity(match[0]), exact: true };
  }
  let nearest: USCity | undefined,
    km = 30;
  for (const c of directory()) {
    if (c.state !== st) continue;
    const d = distance(point, c.point);
    if (d < km) {
      nearest = c;
      km = d;
    }
  }
  return nearest ? { city: nearest, exact: false } : null;
}
export function countyMarket(c: USCity) {
  counts ??= read<Record<string, County>>("counties");
  const county = c.county ? counts[c.county] : undefined;
  if (!county?.total)
    return { county: county ?? null, peers: 0, industries: [] };
  const total = county.total;
  const peers = Object.entries(counts)
    .filter(
      ([id, v]) =>
        id !== c.county &&
        v.total &&
        Math.abs(Math.log(v.total / total)) < Math.log(1.5),
    )
    .sort(
      ([, a], [, b]) =>
        Math.abs(Math.log(a.total! / total)) -
        Math.abs(Math.log(b.total! / total)),
    )
    .slice(0, 15);
  const industries = (["snack", "bakeries"] as const).map((k) => {
    const rates = peers
      .flatMap(([, p]) => (p[k] === undefined ? [] : [p[k]! / p.total!]))
      .sort((a, b) => a - b);
    const n = rates.length;
    const expected =
      n >= 3
        ? ((rates[Math.floor((n - 1) / 2)] + rates[Math.floor(n / 2)]) / 2) *
          total
        : null;
    return {
      name:
        k === "snack"
          ? "Snack and nonalcoholic beverage bars"
          : "Retail bakeries",
      observed: county[k] ?? null,
      expected,
      peers: n,
    };
  });
  return { county, peers: peers.length, industries };
}

export function placeOutline(city: USCity) {
  const features = read<Boundary[]>("boundaries-" + city.state).filter(
    ([id]) => id === city.id,
  );
  if (!features.length) return null;
  return {
    type: "MultiPolygon" as const,
    coordinates: features.map(([, , rings]) => rings),
  };
}

type MarketSnapshot = {
  release: string;
  categories: string[];
  markets: Record<string, number[]>;
};
let profiles: MarketSnapshot | undefined;
export function cityMarket(city: USCity) {
  const snapshot = (profiles ??= read<MarketSnapshot>("place-markets"));
  const target = snapshot.markets[city.id];
  if (!target) return null;
  const [total, classified] = target,
    counts = snapshot.categories.map((key, i) => ({
      key,
      count: target[i + 2],
    }));
  const opportunities = counts
    .filter((c) => c.key === "coffee_shop" || c.key === "bakery")
    .flatMap(({ key, count }) => {
      if (total < 30 || classified / total < 0.7) return [];
      const index = snapshot.categories.indexOf(key) + 2,
        background = total - count;
      const otherColumns = snapshot.categories
        .map((k, i) =>
          ["restaurant", "coffee_shop", "bakery"].includes(k) ? -1 : i + 2,
        )
        .filter((i) => i >= 0);
      const peers = directory()
        .flatMap((p) => {
          const v = snapshot.markets[p.id];
          if (
            !v ||
            p.id === city.id ||
            p.county === city.county ||
            p.kind !== city.kind ||
            v[0] < 30 ||
            v[1] / v[0] < 0.7
          )
            return [];
          const peerBackground = v[0] - v[index],
            ratio = peerBackground / background;
          if (ratio < 2 / 3 || ratio > 1.5) return [];
          let dot = 0,
            a = 0,
            b = 0;
          for (const i of otherColumns) {
            dot += Math.sqrt(target[i] * v[i]);
            a += target[i];
            b += v[i];
          }
          const similarity = a && b ? dot / Math.sqrt(a * b) : 0;
          if (similarity < 0.8) return [];
          return [
            {
              id: p.id,
              city: p.name,
              state: p.state,
              county: p.county,
              similarity,
              ranking: similarity / (1 + Math.abs(Math.log(ratio))),
              count: v[index],
              scaled: v[index] / ratio,
            },
          ];
        })
        .sort((a, b) => b.ranking - a.ranking);
      const seen = new Set<string | null>(),
        eligible = peers
          .filter((p) => {
            if (seen.has(p.county)) return false;
            seen.add(p.county);
            return true;
          })
          .slice(0, 9);
      if (eligible.length < 3) return [];
      const values = eligible.map((p) => p.scaled).sort((a, b) => a - b);
      const median =
        (values[Math.floor((values.length - 1) / 2)] +
          values[Math.floor(values.length / 2)]) /
        2;
      if (median < 1 || values[Math.floor((values.length - 1) / 4)] <= count)
        return [];
      return [
        {
          key,
          observed: count,
          expected: median,
          gap: 1 - count / median,
          peers: eligible,
        },
      ];
    })
    .sort((a, b) => b.gap - a.gap);
  return {
    release: snapshot.release,
    total,
    classified,
    counts,
    opportunities,
  };
}
