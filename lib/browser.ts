import type { XY } from "./model";
import type { FeatureCollection, Feature, Geometry } from "geojson";
export const feature = (
  geometry: Geometry,
  properties: Record<string, unknown>,
): Feature => ({ type: "Feature", geometry, properties });
export const pt = (coordinates: XY, properties: Record<string, unknown>) =>
  feature({ type: "Point", coordinates }, properties);
export const collection = (features: Feature[] = []): FeatureCollection => ({
  type: "FeatureCollection",
  features,
});
export type Layers = {
  opportunity: boolean;
  competitors: boolean;
  partners: boolean;
  activity: boolean;
  other: boolean;
  buildings: boolean;
  boundaries: boolean;
};
