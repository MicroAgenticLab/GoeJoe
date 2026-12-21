import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import manifest from "@/data/site-anchors/manifest.json";

export type Anchor = [
  lng: number,
  lat: number,
  roofMeters: number,
  buildingId: string,
];
type Index = Record<string, Record<string, number>>;
export type SiteAnchors = {
  info: Record<string, BuildingEvidence>;
  anchors: Anchor[];
  municipal: Index;
  outskirts: Index;
  study: Index;
};
const cache = new Map<string, SiteAnchors>();
export function siteAnchors(city: string) {
  if (!Object.hasOwn(manifest, city)) return null;
  let data = cache.get(city);
  if (!data) {
    const { file } = manifest[city as keyof typeof manifest];
    data = JSON.parse(
      gunzipSync(
        readFileSync(join(process.cwd(), "data/site-anchors", file)),
      ).toString(),
    ) as SiteAnchors;
    cache.set(city, data);
  }
  return data;
}

export type BuildingEvidence = {
  name: string | null;
  address: string | null;
  nearby: Record<string, [string | null, number][]>;
};
export function mapSites(city: string) {
  const data = siteAnchors(city);
  if (!data) return null;
  const { info, municipal, outskirts, anchors } = data;
  return {
    municipal,
    outskirts,
    anchors,
    names: Object.fromEntries(
      Object.entries(info).map(([id, value]) => [id, value.name]),
    ),
  };
}
