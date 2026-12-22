import { readInput, apiError } from "@/lib/api-request";
import {
  searchCities,
  detectCity,
  usCity,
  placeOutline,
} from "@/lib/us-cities";
import { xy } from "@/lib/model";
export function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  if (q.has("id")) {
    const c = usCity(q.get("id")!);
    return c
      ? Response.json(placeOutline(c), {
          headers: { "Cache-Control": "public, max-age=86400" },
        })
      : Response.json(null, { status: 404 });
  }
  const query = q.get("q") ?? "";
  const offset = q.get("offset") ?? "0";
  if (query.length > 100 || !/^\d+$/.test(offset) || !Number.isSafeInteger(Number(offset)))
    return apiError(400, "Expected a search of up to 100 characters and a nonnegative integer offset.");
  return Response.json(searchCities(query, Number(offset)));
}
export async function POST(req: Request) {
  const p = await readInput(req, xy, "Invalid coordinates.");
  if (p.response) return p.response;
  return Response.json(detectCity(p.data), {
    headers: { "Cache-Control": "no-store" },
  });
}
