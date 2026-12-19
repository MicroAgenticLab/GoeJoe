import { it, expect } from "vitest";
import { simulate } from "@/lib/simulate";
import type { Scenario, Edit } from "@/lib/scenario";
import { defaults } from "@/lib/model";
import { withCity } from "@/lib/region";
const base: Scenario = {
  city: "round-rock",
  category: "coffee_shop",
  target: "coffee_shop",
  point: [-97.679, 30.509],
  radius: 0.25,
  weights: defaults,
  edits: [],
};
const run = (edits: Edit[], target = base.category) =>
  withCity(base.city, () => simulate({ ...base, edits, target }));
it("recalculates geographic changes reproducibly without changing the source or baseline", () => {
  const original = run([]);
  const edit: Edit = {
    kind: "competitor",
    point: base.point,
    count: 8,
    footprint: 200,
  };
  const changed = run([edit]);
  expect(changed.after.metrics.competitors).toBe(
    original.before.metrics.competitors + 8,
  );
  expect(changed.after.components[0]).toBeLessThanOrEqual(
    original.before.components[0]!,
  );
  expect(changed.after.score).toBeLessThan(original.before.score!);
  expect(changed.after.components.slice(1)).toEqual(original.before.components.slice(1));
  expect(changed.before).toEqual(original.before);
  expect(changed).toEqual(run([edit]));
  expect(run([{ ...edit, kind: "commercial" }]).after.metrics.buildings).toBe(
    original.before.metrics.buildings + 8,
  );
  expect(run([{ ...edit, kind: "residential" }]).after.metrics.total).toBe(
    original.before.metrics.total,
  );
  expect(run([{ ...edit, kind: "complementary" }]).after.metrics.partners).toBe(
    original.before.metrics.partners + 8,
  );
  const competitor = original.nearby.find((p) => p.role === "Competitor")!;
  expect(
    run([{ ...edit, kind: "close", id: competitor.id }]).after.metrics
      .competitors,
  ).toBe(original.before.metrics.competitors - 1);
  expect(() => run([{ ...edit, kind: "close", id: "missing" }])).toThrow();
  expect(run([], "bakery").before).toEqual(original.before);
  expect(run([])).toEqual(original);
});
