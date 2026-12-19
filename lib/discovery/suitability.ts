import type { Concept, Structure } from "./market";
export function suitability(site: Structure, concept: Concept) {
  const direct = site.occupants.some(
    (p) =>
      p.category === concept ||
      (concept === "coffee_shop" && p.category === "cafe"),
  );
  const classified = Boolean(site.kind || site.subtype);
  return {
    score: 40 + (classified ? 30 : 0) + (direct ? 30 : 0),
    classified,
    direct,
    operators: site.foodEvidence.length,
  };
}
