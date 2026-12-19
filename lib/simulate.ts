import { analyze, type Overlay } from "./analysis";
import { categories, role } from "@/config/categories";
import { dataset } from "./data";
import { withinBounds } from "./spatial";
import type { Payload } from "./model";
import type { Scenario, Outcome } from "./scenario";

export function simulate(s: Scenario): Outcome {
  const db = dataset();
  if (!withinBounds(s.point, db.meta.bounds))
    throw new RangeError("Select a site inside the study area.");
  const overlay: Overlay = {
    added: [],
    removed: new Set(),
    buildings: [],
    affected: [],
  };
  for (const [i, edit] of s.edits.entries()) {
    if (edit.kind === "close") {
      const place = db.places.find((p) => p.id === edit.id);
      if (
        !place ||
        role(place, s.target) !== "Competitor" ||
        overlay.removed.has(place.id)
      )
        throw new RangeError(
          "Choose a distinct mapped competitor for each closure.",
        );
      overlay.removed.add(place.id);
      overlay.affected.push([place.x, place.y]);
      continue;
    }
    if (!withinBounds(edit.point, db.meta.bounds))
      throw new RangeError("Place the change inside the study area.");
    overlay.affected.push(edit.point);
    if (edit.kind === "residential" || edit.kind === "commercial") {
      overlay.buildings.push(edit);
      continue;
    }
    const category =
      edit.kind === "competitor" ? s.target : categories[s.target].partners[0];
    for (let n = 0; n < edit.count; n++)
      overlay.added.push({
        id: "scenario-" + i + "-" + n,
        x: edit.point[0],
        y: edit.point[1],
        category,
        tags: ["services_and_business", category],
        sources: [],
        name: "Hypothetical " + category.replaceAll("_", " "),
      });
  }
  const sites = [{ point: s.point, name: "" }];
  const base = analyze(s.category, s.radius, s.weights, sites);
  const next = analyze(
    s.target,
    s.radius,
    s.weights,
    sites,
    [],
    overlay,
    s.category,
  );
  const pins = (records: Payload["nearby"]): Outcome["nearby"] =>
    records.map(({ place, role }) => ({
      id: place.id,
      point: [place.x, place.y],
      role,
      name: place.name || place.id,
    }));
  return {
    simulatedNearby: pins(next.nearby),
    before: base.selected[0],
    after: next.selected[0],
    rankings: next.zones,
    release: db.meta.release,
    revision: ["roads", "context", "buildings"]
      .map((k) => db.meta.assets[k].split(".")[1])
      .join("-"),
    nearby: pins(base.nearby),
  };
}
