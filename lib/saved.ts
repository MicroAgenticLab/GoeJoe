import { z } from "zod";
import { categories } from "@/config/categories";
import { xy, radii, type Saved } from "./model";
const schema = z.array(
  z.object({
    id: z.string(),
    city: z.string().optional(),
    name: z.string().max(180),
    note: z.string().max(500),
    point: xy,
    category: z.string().refine((v) => Object.hasOwn(categories, v)),
    radius: z.number().refine((v) => radii.some((r) => r === v)),
    weights: z.array(z.number().min(0).max(100)).length(5),
    release: z.string(),
  }),
);
export function readSaved(): Saved[] {
  const raw = localStorage.getItem("geojeo:saved:v1") ?? localStorage.getItem("geointel:saved:v1");
  if (!raw) return [];
  return schema.parse(JSON.parse(raw));
}
export function writeSaved(items: Saved[]) {
  localStorage.setItem(
    "geojeo:saved:v1",
    JSON.stringify(schema.parse(items)),
  );
}
