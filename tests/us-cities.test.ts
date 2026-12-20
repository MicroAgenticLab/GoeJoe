import { it, expect } from "vitest";
import {
  usCity,
  searchCities,
  detectCity,
  countyMarket,
} from "@/lib/us-cities";
import {
  costScenarios,
  openingLines,
  monthlyLines,
} from "@/lib/discovery/finance";
it("searches city and state names, distinguishes namesakes and covers Alaska and Hawaii", () => {
  for (const [q, n] of [
    ["Miami, Florida", "Miami"],
    ["Portland OR", "Portland"],
    ["Portland Maine", "Portland"],
    ["Fairbanks AK", "Fairbanks"],
    ["Honolulu Hawaii", "Urban Honolulu"],
  ])
    expect(searchCities(q).cities.some((c) => c.name === n)).toBe(true);
  expect(searchCities("Texas").more).toBe(true);
  expect(detectCity([-80.1918, 25.7617])?.city?.id).toBe("miami");
  expect(detectCity([2.35, 48.86])).toBeNull();
  expect(countyMarket(usCity("miami")!).county?.name).toBe("Miami-Dade County");
});
it("computes itemized scenario totals and signed reserves without guessing missing amounts", () => {
  const costs: Record<string, string> = {
    reserveMonths: "2",
    contingency: "10",
  };
  for (const k of [...openingLines, ...monthlyLines]) {
    costs[k] = "100";
    costs["low." + k] = "50";
    costs["high." + k] = "200";
  }
  const [low, base, high] = costScenarios(costs, "3000");
  expect([low.capital, base.capital, high.capital]).toEqual([1395, 2790, 5580]);
  expect(high.remaining).toBe(-2580);
  delete costs["low.Rent"];
  expect(costScenarios(costs, "3000")[0].capital).toBeNull();
});
it("uses locality-level Overture counts independently of county employer counts", async () => {
  const { cityMarket } = await import("@/lib/us-cities");
  const miami = usCity("miami")!;
  const result = cityMarket(miami)!;
  expect(result.total).toBe(47910);
  expect(result.counts.find((c) => c.key === "coffee_shop")?.count).toBe(187);
  expect(result.release).toBe("2026-11-18.0");
  expect(detectCity([-83.0458, 42.3149])).toBeNull(); // Windsor, Ontario
});

it("reconciles Austin's outer areas and city totals without double-counting shared grid cells", async () => {
  const { cityAreas } = await import("@/lib/city-areas");
  const { scopedAreas } = await import("@/lib/area-scope");
  const { cityMarket } = await import("@/lib/us-cities");
  const city = usCity("austin")!,
    inside = cityAreas(city),
    outside = cityAreas(city, "outskirts");
  const all = scopedAreas(inside, outside, "combined");
  const sum = (rows: typeof all, key: number) =>
    rows.reduce((n, row) => n + row[key], 0);
  expect(inside.some((a) => a[3] > 30.44)).toBe(true);
  expect(outside.length).toBeGreaterThan(0);
  expect(new Set(all.map((a) => a.slice(0, 2).join())).size).toBe(all.length);
  expect(sum(inside, 4)).toBe(cityMarket(city)!.total);
  for (let key = 4; key < inside[0].length; key++)
    expect(sum(all, key)).toBe(sum(inside, key) + sum(outside, key));
});
