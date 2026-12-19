import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import path from "node:path";
import {
  categories,
  partnerImportance,
  commercialRoots,
} from "@/config/categories";
import { metadata } from "./data";
import type { Result } from "./model";
import { currentCity, cityRoot } from "./region";
export const referencePath = () =>
  path.join(
    process.cwd(),
    "data",
    currentCity().directory,
    "reference.json.gz",
  );
// Increment when a raw indicator or its eligibility definition changes.
const modelVersion = 1;
export function signature() {
  return createHash("sha256")
    .update(
      JSON.stringify([
        modelVersion,
        metadata(),
        categories,
        partnerImportance,
        [...commercialRoots],
      ]),
    )
    .digest("hex");
}
type Snapshot = { signature: string; rows: Record<string, Result[]> };
const snapshots = new Map<string, Snapshot | null>();
export function publishedRows(category: string, radius: number) {
  let snapshot = snapshots.get(currentCity().id);
  if (snapshot === undefined) {
    snapshot = null;
    const meta = metadata();
    if (
      existsSync(referencePath()) &&
      Object.values(meta.assets).every((file) =>
        existsSync(path.join(cityRoot(), file)),
      )
    ) {
      try {
        const parsed: Snapshot = JSON.parse(
          gunzipSync(readFileSync(referencePath())).toString(),
        );
        if (parsed.signature === signature()) snapshot = parsed;
      } catch {
        console.warn("Recalculating unavailable regional reference tables.");
      }
    }
  }
  snapshots.set(currentCity().id, snapshot ?? null);
  return snapshot?.rows[category + ":" + radius];
}
