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
  return Response.json(
    searchCities(
      (q.get("q") ?? "").slice(0, 100),
      Math.max(0, parseInt(q.get("offset") ?? "0", 10) || 0),
    ),
  );
}
export async function POST(req: Request) {
  const p = xy.safeParse(await req.json().catch(() => null));
  if (!p.success)
    return Response.json({ error: "Invalid coordinates" }, { status: 400 });
  return Response.json(detectCity(p.data), {
    headers: { "Cache-Control": "no-store" },
  });
}
