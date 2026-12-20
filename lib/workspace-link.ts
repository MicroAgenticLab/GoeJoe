import { categories } from "@/config/categories";
import { defaults, radii, xy, type XY } from "./model";
export type Preferences = {
  category: string;
  radius: number;
  weights: number[];
};
export function preferences(params: URLSearchParams): Preferences {
  const category = params.get("category") ?? "coffee_shop",
    radius = Number(params.get("radius") ?? 1);
  const weights = params.get("weights")?.split(",").map(Number);
  return {
    category: Object.hasOwn(categories, category) ? category : "coffee_shop",
    radius: radii.some((r) => r === radius) ? radius : 1,
    weights:
      weights?.length === 5 &&
      weights.every((n) => Number.isFinite(n) && n >= 0 && n <= 100)
        ? weights
        : defaults,
  };
}
export function workspaceLink(
  city: string,
  p: Preferences,
  release?: string,
  point?: XY,
  coverage: "city" | "study" = "study",
) {
  const q = new URLSearchParams({
    city,
    coverage,
    category: p.category,
    radius: String(p.radius),
    weights: p.weights.join(","),
  });
  if (release) q.set("release", release);
  if (point) q.set("point", point.join(","));
  return "/?" + q;
}
export function sharedPoint(params: URLSearchParams) {
  const p = params.get("point");
  if (!p) return null;
  const v = xy.safeParse(p.split(",").map(Number));
  return v.success ? v.data : null;
}
