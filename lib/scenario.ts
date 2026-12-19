import { z } from "zod";
import { categories } from "@/config/categories";
import { xy, radii, type Result } from "./model";

const concept = z.string().refine((key) => Object.hasOwn(categories, key));
export const scenarioInput = z.object({
  city: z.string(),
  category: concept,
  target: concept,
  point: xy,
  radius: z.number().refine((r) => radii.some((v) => v === r)),
  weights: z.array(z.number().min(0).max(100)).length(5),
  edits: z
    .array(
      z.object({
        kind: z.enum([
          "competitor",
          "close",
          "complementary",
          "residential",
          "commercial",
        ]),
        point: xy,
        count: z.number().int().min(1).max(30),
        footprint: z.number().min(1).max(100000),
        id: z.string().max(150).optional(),
      }),
    )
    .max(12),
});
export type Scenario = z.infer<typeof scenarioInput>;
export type Edit = Scenario["edits"][number];
export type Outcome = {
  before: Result;
  after: Result;
  rankings: Result[];
  simulatedNearby: Outcome["nearby"];
  nearby: { id: string; point: [number, number]; name: string; role: string }[];
  release: string;
  revision: string;
};
