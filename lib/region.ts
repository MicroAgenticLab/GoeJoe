import { AsyncLocalStorage } from "node:async_hooks";
import path from "node:path";
import { existsSync, readFileSync } from "node:fs";
import catalog from "@/config/cities.json";
const context = new AsyncLocalStorage<(typeof catalog)[number]>();
export const currentCity = () => context.getStore() ?? catalog[0];
export const cityRoot = () =>
  path.join(process.cwd(), "public/data", currentCity().directory);
export function withCity<T>(id: string, run: () => T): T {
  const city = catalog.find((c) => c.id === id);
  if (!city) throw Error("Unknown city");
  return context.run(city, run);
}
export function availableCities() {
  return catalog.filter((city) => {
    const dir = path.join(process.cwd(), "public/data", city.directory);
    try {
      const m = JSON.parse(
        readFileSync(path.join(dir, "manifest.json"), "utf8"),
      );
      return (
        m.city === city.name &&
        m.release === city.release &&
        m.counts.places > 0 &&
        [
          "places",
          "categories",
          "buildings",
          "infrastructure",
          "major",
          "roads",
          "context",
          "exclusions",
          "boundaries",
        ].every((k) => typeof m.assets[k] === "string") &&
        Object.values(m.assets).every(
          (file) =>
            typeof file === "string" &&
            path.basename(file) === file &&
            existsSync(path.join(dir, file)),
        )
      );
    } catch {
      return false;
    }
  });
}
