import { expect, it, describe, vi } from "vitest";
import {
  distance,
  PointIndex,
  withinBounds,
  segmentDistance,
} from "@/lib/spatial";
import { normalize, percentile, total, rank } from "@/lib/scoring";
import { role, categories } from "@/config/categories";
import { dataset, asset } from "@/lib/data";
import { analyze } from "@/lib/analysis";
import { csv, reportRows } from "@/lib/report";
import {
  defaults,
  safeWebsite,
  safePhone,
  type XY,
  type Saved,
} from "@/lib/model";
import { readSaved, writeSaved } from "@/lib/saved";
describe("spatial calculations", () => {
  it("uses kilometers and includes an exact boundary point", () => {
    expect(distance([0, 0], [1, 0])).toBeCloseTo(111.195, 2);
    const p: XY[] = [
      [0, 0],
      [1, 0],
      [2, 0],
    ];
    const idx = new PointIndex(p, (v) => v);
    expect(idx.query([0, 0], distance([0, 0], [1, 0]))).toHaveLength(2);
    expect(idx.query([-20, 0], 1)).toEqual([]);
    expect(withinBounds([1, 1], [0, 0, 1, 1])).toBe(true);
    expect(segmentDistance([0, 0], [-1, 0], [1, 0])).toBe(0);
  });
  it("counts one role per record, giving direct matches priority", () => {
    const p = {
      x: 0,
      y: 0,
      id: "fixture",
      category: "coffee_shop",
      tags: ["hotel", "gym"],
      sources: [],
    };
    expect(role(p, "coffee_shop")).toBe("Competitor");
    expect(role({ ...p, category: "bookstore" }, "coffee_shop")).toBe(
      "Complementary",
    );
  });
});
describe("score normalization", () => {
  it("uses midrank for ties, renormalizes missing factors and handles zero input", () => {
    expect(percentile([1, 2, 2, 3], 2)).toBe(50);
    expect(percentile([], 0)).toBeNull();
    expect(normalize([1, 3, 5], [1, 2, null])).toEqual([0.25, 0.75, 0]);
    expect(total([null, null, null, 100, 90], defaults)).toBeNull();
    expect(total([50, 50, 50, null, null], defaults)).toBe(50);
    expect(normalize([0, 0, 0, 0, 0], [1, 1, 1, 1, 1])).toEqual([
      0.3, 0.25, 0.2, 0.15, 0.1,
    ]);
  });
});
describe("regional integration", () => {
  it("validates real IDs, taxonomy and coverage", () => {
    const d = dataset();
    expect(d.meta.counts.places).toBeGreaterThan(50000);
    expect(new Set(d.places.map((p) => p.id)).size).toBe(d.places.length);
    const taxonomy = asset("categories");
    for (const key of Object.keys(categories))
      expect(taxonomy[key]).toBeGreaterThan(0);
  });
  it("computes distinct zones, consistent comparisons and traceable reports", () => {
    const d = analyze("coffee_shop", 1, defaults);
    expect(d.zones.length).toBeGreaterThanOrEqual(5);
    expect(rank([], 1)).toEqual([]);
    for (const [i, r] of d.zones.entries()) {
      expect(r.score).toBe(total(r.components, defaults));
      for (const other of d.zones.slice(i + 1))
        expect(distance(r.point, other.point)).toBeGreaterThanOrEqual(1.15);
    }
    const x = analyze("coffee_shop", 1, defaults, d.zones.slice(0, 2));
    expect(x.selected.map((s) => s.score)).toEqual(
      d.zones.slice(0, 2).map((s) => s.score),
    );
    expect(x.nearby.every((o) => o.distance <= 1.609344)).toBe(true);
    expect(x.selected[0].metrics.density).toBeCloseTo(
      x.selected[0].metrics.total / (Math.PI * 1.609344 ** 2),
    );
    expect(
      analyze(
        "coffee_shop",
        1,
        defaults,
        [],
        [
          [0, 0],
          [1, 0],
          [1, 1],
        ],
      ).zones,
    ).toEqual([]);
    expect(
      csv(reportRows(x.selected, "Coffee shop", 1, defaults, dataset().meta)),
    ).toContain(dataset().meta.release);
  });
});
it("validates actionable links, spreadsheet cells and saved settings", () => {
  expect(safeWebsite("javascript:alert(1)")).toBeUndefined();
  expect(safePhone("abc")).toBeUndefined();
  expect(csv([["=1+1"]])).toContain("'=1+1");
  const map = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => map.get(k),
    setItem: (k: string, v: string) => map.set(k, v),
  });
  const item: Saved = {
    id: "fixture",
    point: [0, 0],
    name: "Study",
    note: "Note",
    category: "coffee_shop",
    radius: 1,
    weights: defaults,
    release: "test",
  };
  map.set("geointel:saved:v1", JSON.stringify([item]));
  expect(readSaved()).toEqual([item]);
  writeSaved([item]);
  expect(readSaved()).toEqual([item]);
  map.set("geojeo:saved:v1", "{}");
  expect(readSaved).toThrow();
  vi.unstubAllGlobals();
});
