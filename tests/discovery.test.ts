import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import inside from "@turf/boolean-point-in-polygon";
import {
  discover,
  quantile,
  similarity,
  type Structure,
} from "@/lib/discovery/market";
import {
  calculate,
  openingLines,
  monthlyLines,
  benchmark,
  regionalEstimate,
} from "@/lib/discovery/finance";
import { availableCities, withCity } from "@/lib/region";
import { distance } from "@/lib/spatial";
import type { XY } from "@/lib/model";
import { POST } from "@/app/api/discover/route";
it("attaches every candidate pin to a compatible source footprint and food occupant", () => {
  for (const c of availableCities()) {
    const { buildings } = JSON.parse(
      gunzipSync(
        readFileSync("data/" + c.id + "/discovery-buildings.json.gz"),
      ).toString(),
    ) as { buildings: Structure[] };
    expect(buildings.length).toBeGreaterThan(0);
    expect(new Set(buildings.map((b) => b.id)).size).toBe(buildings.length);
    for (const b of buildings) {
      expect(b.id).toBeTruthy();
      expect(inside(b.point, b.geometry)).toBe(true);
      expect(b.area).toBeGreaterThan(0);
      expect(b.foodEvidence.length).toBeGreaterThan(0);
      expect(
        b.foodEvidence.every((id) => b.occupants.some((p) => p.id === id)),
      ).toBe(true);
      expect([null, "commercial"]).toContain(b.subtype);
      if (!b.subtype && !b.kind) {
        const names = b.occupants
          .filter((p) => b.foodEvidence.includes(p.id) && p.name)
          .map((p) => p.name!.toLowerCase().trim());
        expect(new Set(names).size).toBeGreaterThanOrEqual(2);
      }
    }
  }
});
it("returns consistently underrepresented concepts with non-overlapping scale-compatible peers", () => {
  for (const c of availableCities())
    withCity(c.id, () => {
      const d = discover({ point: c.center as XY, radius: 1 });
      expect(d.opportunities.length).toBeGreaterThan(0);
      for (const o of d.opportunities) {
        expect(o.lower).toBeGreaterThan(o.observed);
        expect(o.expected).toBeGreaterThan(0);
        expect(o.peers.length).toBeGreaterThanOrEqual(3);
        for (const peer of o.peers)
          expect(distance(c.center as XY, peer.point)).toBeGreaterThanOrEqual(
            (1 + peer.radius) * 1.609344,
          );
        expect(similarity(d.target, d.target, o.category)).toBeCloseTo(1);
      }
    });
  expect(quantile([1, 2, 3, 4, 1000], 0.5)).toBe(3);
});
it("rejects invalid areas and cities", async () => {
  for (const [city, point] of [
    ["miami", [-80, 26]],
    ["austin", [0, 0]],
  ]) {
    const response = await POST(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({ city, point, radius: 1 }),
      }),
    );
    expect(response.status).toBeGreaterThanOrEqual(400);
  }
});
it("separates missing expenses, reserves, contingency and break-even assumptions", () => {
  const inputs = Object.fromEntries(
    [...openingLines, ...monthlyLines].map((k) => [k, "100"]),
  );
  expect(calculate({}).capital).toBeNull();
  expect(
    calculate({
      ...inputs,
      reserveMonths: "2",
      contingency: "10",
      sale: "5",
      margin: "50",
      fixed: "1000",
    }),
  ).toEqual({
    opening: 900,
    monthly: 900,
    reserve: 1800,
    capital: 2790,
    transactions: 400,
  });
  expect(
    calculate({ sale: "2", fixed: "200", margin: "110" }).transactions,
  ).toBeNull();
  expect(benchmark("bakery", "franchise", "small", "lease")).toBeNull();
  expect(
    benchmark("coffee_shop", "independent", "small", "purchase"),
  ).toBeNull();
  expect(regionalEstimate("1200", "100")).toEqual({
    rent: 2710,
    payroll: 1383,
  });
});

it("removes the investigated business from peer comparisons and handles missing geography", () => {
  withCity("austin", () => {
    const { target } = discover({ point: [-97.738, 30.276], radius: 0.5 });
    const extra = structuredClone(target);
    extra.total += 200;
    extra.conceptFeatures.coffee_shop.observed += 200;
    expect(similarity(target, extra, "coffee_shop")).toBeCloseTo(1);
    extra.geography = null;
    expect(similarity(target, extra, "coffee_shop")).toBeCloseTo(1);
  });
});
it("withholds findings when there are insufficient nonoverlapping peers", () => {
  withCity("georgetown", () => {
    const result = discover({ point: [-97.678, 30.635], radius: 5 });
    expect(result.opportunities).toEqual([]);
  });
});
it("rejects a self-crossing custom market and computes the true selected polygon area", async () => {
  const area = { city: "austin", point: [-97.738, 30.276], radius: 1 };
  const ring = [
    [-97.74, 30.274],
    [-97.736, 30.274],
    [-97.736, 30.278],
    [-97.74, 30.278],
  ];
  const post = (polygon: number[][]) =>
    POST(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({ ...area, polygon }),
      }),
    );
  expect((await post([ring[0], ring[2], ring[1], ring[3]])).status).toBe(422);
  const result = await (await post(ring)).json();
  expect(result.target.km2).toBeGreaterThan(0.15);
  expect(result.target.km2).toBeLessThan(0.19);
});
