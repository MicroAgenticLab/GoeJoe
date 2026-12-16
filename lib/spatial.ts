import RBush from "rbush";
import type { XY } from "./model";
const rad = Math.PI / 180;
export function distance(a: XY, b: XY) {
  const d =
    Math.sin(((a[1] - b[1]) * rad) / 2) ** 2 +
    Math.cos(a[1] * rad) *
      Math.cos(b[1] * rad) *
      Math.sin(((a[0] - b[0]) * rad) / 2) ** 2;
  return 12742.0176 * Math.asin(Math.sqrt(Math.min(1, d)));
}
export function withinBounds([x, y]: XY, b: number[]) {
  return x >= b[0] && y >= b[1] && x <= b[2] && y <= b[3];
}
export class PointIndex<T> {
  private tree = new RBush<{
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    value: T;
  }>();
  constructor(values: T[], coords: (v: T) => XY) {
    this.tree.load(
      values.map((value) => {
        const [x, y] = coords(value);
        return { minX: x, maxX: x, minY: y, maxY: y, value };
      }),
    );
  }
  query(p: XY, km: number) {
    const dy = km / 110,
      dx = dy / Math.cos((Math.abs(p[1]) + dy) * rad);
    return this.tree
      .search({
        minX: p[0] - dx,
        minY: p[1] - dy,
        maxX: p[0] + dx,
        maxY: p[1] + dy,
      })
      .flatMap((i) => {
        const d = distance(p, [i.minX, i.minY]);
        return d <= km ? [{ value: i.value, d }] : [];
      });
  }
}
export function segmentDistance(p: XY, a: XY, b: XY) {
  const cos = Math.cos(p[1] * rad),
    dx = (b[0] - a[0]) * cos,
    dy = b[1] - a[1];
  const t = Math.max(
    0,
    Math.min(
      1,
      ((p[0] - a[0]) * cos * dx + (p[1] - a[1]) * dy) /
        (dx * dx + dy * dy || 1),
    ),
  );
  return distance(p, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
}
