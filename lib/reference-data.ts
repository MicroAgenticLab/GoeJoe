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
export const referencePath = path.join(
  process.cwd(),
  "data",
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
let snapshot: Snapshot | null | undefined;
export function publishedRows(category: string, radius: number) {
  if (snapshot === undefined) {
    snapshot = null;
    const meta = metadata();
    if (
      existsSync(referencePath) &&
      Object.values(meta.assets).every((file) =>
        existsSync(path.join(process.cwd(), "public/data", file)),
      )
    ) {
      try {
        const parsed: Snapshot = JSON.parse(
          gunzipSync(readFileSync(referencePath)).toString(),
        );
        if (parsed.signature === signature()) snapshot = parsed;
      } catch {
        console.warn("Recalculating unavailable regional reference tables.");
      }
    }
  }
  return snapshot?.rows[category + ":" + radius];
}
