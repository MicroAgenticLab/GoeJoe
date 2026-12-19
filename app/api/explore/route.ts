import { z } from "zod";
import { analyze, markers, search } from "@/lib/analysis";
import { asset, dataset, metadata } from "@/lib/data";
import { categories } from "@/config/categories";
import { defaults, radii, xy } from "@/lib/model";
import { withinBounds } from "@/lib/spatial";
const category = z.string().refine((v) => Object.hasOwn(categories, v));
const config = z.object({
  category,
  radius: z.number().refine((v) => radii.some((r) => r === v)),
  weights: z.array(z.number().min(0).max(100)).length(5),
  locations: z
    .array(z.object({ point: xy, name: z.string().max(180) }))
    .max(4)
    .default([]),
  polygon: z.array(xy).max(80).default([]),
});
export const runtime = "nodejs";
async function post(request: Request) {
  try {
    const body = await request.text();
    if (body.length > 12000)
      return Response.json({ error: "Request too large" }, { status: 413 });
    const checked = config.safeParse(JSON.parse(body));
    if (!checked.success)
      return Response.json(
        { error: "Invalid analysis configuration" },
        { status: 400 },
      );
    const { category, radius, weights, locations, polygon } = checked.data;
    if (locations.some((l) => !withinBounds(l.point, metadata().bounds)))
      return Response.json(
        { error: "Select a point inside the current study area." },
        { status: 422 },
      );
    return Response.json(
      analyze(category, radius, weights, locations, polygon),
    );
  } catch (e) {
    console.error(e);
    return Response.json(
      { error: "The regional dataset could not be analyzed." },
      { status: 503 },
    );
  }
}
async function get(request: Request) {
  try {
    const p = new URL(request.url).searchParams;
    if (p.has("boundary"))
      return Response.json(
        metadata().assets.administrative ? asset("administrative") : null,
      );
    if (p.has("search"))
      return Response.json(search((p.get("search") ?? "").slice(0, 120)));
    if (p.has("id")) {
      const place = dataset().places.find((i) => i.id === p.get("id"));
      return Response.json(place ?? null, { status: place ? 200 : 404 });
    }
    if (p.has("markers")) {
      const c = category.safeParse(p.get("markers"));
      return c.success
        ? Response.json(markers(c.data), {
            headers: { "Cache-Control": "public, max-age=3600" },
          })
        : Response.json(null, { status: 400 });
    }
    const taxonomy = asset("categories");
    return Response.json({
      manifest: metadata(),
      supportedCategories: Object.keys(categories).filter((c) =>
        Object.hasOwn(taxonomy, c),
      ),
      initial: analyze("coffee_shop", 1, defaults),
    });
  } catch (e) {
    console.error(e);
    return Response.json(
      {
        error:
          "Dataset unavailable. Retry after the extract has been published.",
      },
      { status: 503 },
    );
  }
}

import { withCity, availableCities } from "@/lib/region";
function scoped(request: Request, handler: (r: Request) => Promise<Response>) {
  const id = new URL(request.url).searchParams.get("city") ?? "austin";
  if (!availableCities().some((c) => c.id === id))
    return Response.json(
      { error: "Dataset unavailable for this city." },
      { status: 404 },
    );
  return withCity(id, () => handler(request));
}
export const GET = (request: Request) => scoped(request, get);
export const POST = (request: Request) => scoped(request, post);
