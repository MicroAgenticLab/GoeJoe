import { mkdirSync, writeFileSync, renameSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { dirname } from "node:path";
import { buildReference } from "@/lib/analysis";
import { referencePath, signature, publishedRows } from "@/lib/reference-data";
import { categories } from "@/config/categories";
import { radii, type Result } from "@/lib/model";
import { withCity, availableCities } from "@/lib/region";
for (const city of availableCities())
  withCity(city.id, () => {
    const file = referencePath();
    const rows: Record<string, Result[]> = {};
    if (!publishedRows("coffee_shop", 1)) {
      for (const category of Object.keys(categories)) {
        for (const radius of radii)
          rows[category + ":" + radius] = buildReference(category, radius);
        console.log("Calculated " + categories[category].label);
      }
      mkdirSync(dirname(file), { recursive: true });
      const staging = file + "." + process.pid + ".tmp";
      writeFileSync(
        staging,
        gzipSync(JSON.stringify({ signature: signature(), rows })),
      );
      renameSync(staging, file);
    } else console.log("Regional scoring tables match the dataset and model.");
  });
