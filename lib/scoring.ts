import { defaults, type Result } from "./model";
import { distance } from "./spatial";
export function normalize(
  weights: number[],
  available: (number | null)[],
): number[] {
  const selected = weights.map((w, i) =>
    available[i] === null ? 0 : Math.max(0, w),
  );
  const sum = selected.reduce((a, b) => a + b, 0);
  return sum
    ? selected.map((w) => w / sum)
    : weights === defaults
      ? selected
      : normalize(defaults, available);
}
export function percentile(sorted: number[], value: number) {
  if (!sorted.length) return null;
  function bound(upper: boolean) {
    let a = 0,
      b = sorted.length;
    while (a < b) {
      const m = (a + b) >>> 1;
      if (sorted[m] < value || (upper && sorted[m] === value)) a = m + 1;
      else b = m;
    }
    return a;
  }
  return Math.round((50 * (bound(false) + bound(true))) / sorted.length);
}
export function total(parts: (number | null)[], weights: number[]) {
  if (parts.filter((v) => v !== null).length < 3) return null;
  const w = normalize(weights, parts);
  return Math.round(parts.reduce<number>((s, v, i) => s + (v ?? 0) * w[i], 0));
}
export function rank(results: Result[], spacing: number) {
  const picked: Result[] = [];
  for (const r of results
    .filter((r) => r.eligible && r.score !== null)
    .sort((a, b) => b.score! - a.score! || a.id.localeCompare(b.id))) {
    if (
      picked.every(
        (other) =>
          distance(other.point, r.point) >= spacing && other.name !== r.name,
      )
    )
      picked.push(r);
    if (picked.length === 6) break;
  }
  return picked;
}
export function interpretation(score: number | null) {
  return score === null
    ? "Insufficient coverage"
    : score >= 80
      ? "Strong indicators"
      : score >= 60
        ? "Promising indicators"
        : score >= 40
          ? "Mixed indicators"
          : "Weak indicators";
}
