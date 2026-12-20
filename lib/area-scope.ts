import type { CityArea } from "./city-areas";
export type AreaScope = "combined" | "municipal" | "outskirts";
export function scopedAreas(
  city: CityArea[],
  fringe: CityArea[],
  scope: AreaScope,
): CityArea[] {
  if (scope === "municipal") return city;
  if (scope === "outskirts") return fringe;
  const rows = new Map(city.map((a) => [a[0] + "," + a[1], a]));
  for (const b of fringe) {
    const key = b[0] + "," + b[1],
      a = rows.get(key);
    if (!a) {
      rows.set(key, b);
      continue;
    }
    const total = a[4] + b[4];
    rows.set(key, [
      a[0],
      a[1],
      (a[2] * a[4] + b[2] * b[4]) / total,
      (a[3] * a[4] + b[3] * b[4]) / total,
      total,
      ...a.slice(5).map((n, i) => n + b[5 + i]),
    ]);
  }
  return Array.from(rows.values());
}
