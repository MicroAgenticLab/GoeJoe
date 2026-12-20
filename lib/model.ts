import { z } from "zod";
export type XY = [number, number];
export const xy = z.tuple([
  z.number().min(-180).max(180),
  z.number().min(-90).max(90),
]);
export const placeSchema = z.object({
  id: z.string(),
  x: z.number().min(-180).max(180),
  y: z.number().min(-90).max(90),
  name: z.string().optional(),
  category: z.string().optional(),
  basic: z.string().optional(),
  tags: z.array(z.string()),
  address: z
    .object({
      freeform: z.string().nullish(),
      locality: z.string().nullish(),
      postcode: z.string().nullish(),
    })
    .optional(),
  phone: z.string().optional(),
  website: z.string().optional(),
  confidence: z.number().optional(),
  status: z.string().optional(),
  sources: z.array(z.string()),
  socials: z.array(z.string()).optional(),
});
export type Place = z.infer<typeof placeSchema>;
export const radii = [0.25, 0.5, 1, 2, 5] as const;
export const factors = [
  "Competition gap",
  "Complementary businesses",
  "Commercial activity",
  "Building density",
  "Road infrastructure",
];
export const presets: Record<string, number[]> = {
  Default: [30, 25, 20, 15, 10],
  Balanced: [20, 20, 20, 20, 20],
  "Competition focused": [50, 15, 15, 10, 10],
  "Commercial activity focused": [15, 15, 50, 10, 10],
  "Complementary business focused": [15, 50, 15, 10, 10],
};
export const defaults = presets.Default;
export interface DatasetMetadata {
  city: string;
  release: string;
  extracted: string;
  bounds: number[];
  bufferKm: number;
  counts: Record<string, number>;
  assets: Record<string, string>;
}
export interface AnalysisLocation {
  point: XY;
  name: string;
}
export interface Metrics {
  classifiedShare: number | null;
  confidenceShare: number | null;
  commercialClusterDistance: number | null;
  commercialConcentration: number;
  total: number;
  competitors: number;
  partners: number;
  diversity: number;
  partnerDiversity: number;
  nearest: number | null;
  partnerNearest: number | null;
  buildings: number;
  coverage: number;
  roadDensity: number;
  majorDistance: number | null;
  roadName: string | null;
  density: number;
  competitorDensity: number;
  partnerDensity: number;
  buildingDensity: number;
  facilities: number;
  quadrants: number[];
  clusterCount: number;
  raw: (number | null)[];
}
export interface Result extends AnalysisLocation {
  roof?: number;
  buildingId?: string;
  id: string;
  score: number | null;
  components: (number | null)[];
  metrics: Metrics;
  quality: string;
  eligible: boolean;
}
export interface Payload {
  zones: Result[];
  cells: { point: XY; id: string; score: number }[];
  selected: Result[];
  nearby: { place: Place; distance: number; role: string }[];
  eligible: number;
}
export interface Saved extends AnalysisLocation {
  city?: string;
  id: string;
  note: string;
  category: string;
  radius: number;
  weights: number[];
  release: string;
}
export const pretty = (s?: string) => s?.replaceAll("_", " ") ?? "Unclassified";
export function safeWebsite(value?: string) {
  try {
    const url = new URL(value || "");
    return ["https:", "http:"].includes(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}
export function safePhone(value?: string) {
  return value &&
    /^\+?[\d ().-]{7,24}$/.test(value) &&
    value.replace(/\D/g, "").length >= 7
    ? "tel:" + value.replace(/[^+\d]/g, "")
    : undefined;
}
