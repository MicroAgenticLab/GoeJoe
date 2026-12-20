import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { join } from "node:path";
import type { USCity } from "./us-cities";
export type CityArea = [
  column: number,
  row: number,
  longitude: number,
  latitude: number,
  total: number,
  ...counts: number[],
];
type Source = "areas" | "outskirts";
const cache = new Map<
  Source,
  { state: string; areas: Record<string, CityArea[]> }
>();
export function cityAreas(city: USCity, source: Source = "areas") {
  let state = cache.get(source);
  if (state?.state !== city.state) {
    const root = join(process.cwd(), "data/us", source);
    const manifest = JSON.parse(
      readFileSync(join(root, "manifest.json"), "utf8"),
    ) as { states: Record<string, string> };
    const filename = manifest.states[city.state];
    if (!filename) return [];
    state = {
      state: city.state,
      areas: JSON.parse(
        gunzipSync(readFileSync(join(root, filename))).toString(),
      ),
    };
    cache.set(source, state);
  }
  return state.areas[city.id] ?? [];
}
