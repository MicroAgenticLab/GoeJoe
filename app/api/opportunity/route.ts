import { apiError } from "@/lib/api-request";
import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import { siteAnchors } from "@/lib/site-anchors";
import { categories } from "@/config/categories";
import { segmentDistance, distance } from "@/lib/spatial";
import type { XY } from "@/lib/model";

const poiTypes: Record<string, string[]> = {
  coffee_shop: ["cafe", "coffee_shop"],
  bakery: ["bakery"],
  restaurant: ["restaurant"],
  grocery_store: ["supermarket", "grocery"],
  barber: ["barber"],
  beauty_salon: ["beauty", "hairdresser"],
  gym: ["fitness_centre"],
  pharmacy: ["pharmacy"],
  dental_clinic: ["dentist"],
  automotive_repair: ["car_repair"],
  pet_store: ["pet"],
  clothing_store: ["clothes"],
  hotel: ["hotel"],
  child_care_and_day_care: ["childcare"],
  veterinarian: ["veterinary"],
};
async function nearbyContext(point: XY, category: string) {
  const zoom = 14,
    scale = 2 ** zoom;
  const x = Math.floor(((point[0] + 180) / 360) * scale);
  const y = Math.floor(
    ((1 - Math.asinh(Math.tan((point[1] * Math.PI) / 180)) / Math.PI) / 2) *
      scale,
  );
  const catalog = await fetch("https://tiles.openfreemap.org/planet", {
    next: { revalidate: 86400 },
    signal: AbortSignal.timeout(4000),
  });
  if (!catalog.ok) throw Error("Tile catalog unavailable");
  const template = (await catalog.json()).tiles[0] as string;
  const url = template
    .replace("{z}", String(zoom))
    .replace("{x}", String(x))
    .replace("{y}", String(y));
  if (new URL(url).origin !== "https://tiles.openfreemap.org") return null;
  const tile = await fetch(url, { signal: AbortSignal.timeout(4000) });
  if (!tile.ok) throw Error("Tile unavailable");
  const { layers } = new VectorTile(
    new PbfReader(new Uint8Array(await tile.arrayBuffer())),
  );
  const layer = layers.transportation_name;
  let nearest: string | null = null,
    limit = 0.25;
  for (let i = 0; i < (layer?.length ?? 0); i++) {
    const feature = layer.feature(i);
    if (!feature.properties.name || feature.type !== 2) continue;
    const geometry = feature.toGeoJSON(x, y, zoom).geometry;
    const lines =
      geometry.type === "LineString"
        ? [geometry.coordinates]
        : geometry.type === "MultiLineString"
          ? geometry.coordinates
          : [];
    for (const line of lines)
      for (let j = 1; j < line.length; j++) {
        const km = segmentDistance(point, line[j - 1] as XY, line[j] as XY);
        if (km < limit) {
          limit = km;
          nearest = String(feature.properties.name);
        }
      }
  }
  const competitors: [string, number][] = [];
  const poi = layers.poi;
  for (let i = 0; i < (poi?.length ?? 0); i++) {
    const f = poi.feature(i),
      name = f.properties.name;
    if (
      typeof name !== "string" ||
      !poiTypes[category]?.includes(String(f.properties.subclass))
    )
      continue;
    const geometry = f.toGeoJSON(x, y, zoom).geometry;
    if (geometry.type !== "Point") continue;
    const meters = Math.round(
      1000 * distance(point, geometry.coordinates as XY),
    );
    if (meters <= 500) competitors.push([name, meters]);
  }
  return {
    name: nearest ? "Near " + nearest : null,
    address: null,
    competitors: competitors
      .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))
      .slice(0, 3),
  };
}
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams,
    city = p.get("city") ?? "",
    category = p.get("category") ?? "";
  if (!Object.hasOwn(categories, category))
    return apiError(400, "Unknown opportunity category.");
  const id = p.get("building");
  if (id) {
    const info = siteAnchors(city)?.info[id];
    if (!info || !Object.hasOwn(info, "nearby"))
      return apiError(404, "Building context unavailable.");
    return Response.json({
      name: info.name,
      address: info.address,
      competitors: info.nearby[category] ?? [],
    });
  }
  const pair = p.get("point")?.split(",");
  if (
    !pair ||
    pair.length !== 2 ||
    pair.some((v) => !v.trim() || !Number.isFinite(Number(v)))
  )
    return apiError(400, "Expected a longitude,latitude pair.");
  const point = pair.map(Number) as XY;
  if (Math.abs(point[0]) >= 180 || Math.abs(point[1]) > 80)
    return apiError(400, "Point is outside supported map bounds.");
  try {
    return Response.json(await nearbyContext(point, category), {
      headers: { "Cache-Control": "public, max-age=86400" },
    });
  } catch {
    return Response.json({ name: null, error: "Map context unavailable." }, { status: 503 });
  }
}
