import { z } from "zod";
import { withCity, availableCities } from "@/lib/region";
import { radii, xy } from "@/lib/model";
import { withinBounds } from "@/lib/spatial";
import { discover } from "@/lib/discovery/market";
export const runtime = "nodejs";
const requestSchema = z.object({
  city: z.string(),
  point: xy,
  radius: z.number().refine((r) => radii.some((v) => v === r)),
  polygon: z.array(xy).min(3).max(64).optional(),
});
export async function POST(request: Request) {
  const input = requestSchema.safeParse(await request.json().catch(() => null));
  if (!input.success)
    return Response.json(
      { error: "Choose a valid study area." },
      { status: 400 },
    );
  const { city, ...area } = input.data;
  const region = availableCities().find((c) => c.id === city);
  if (!region)
    return Response.json({ error: "City data unavailable." }, { status: 404 });
  if (
    ![area.point, ...(area.polygon ?? [])].every((p) =>
      withinBounds(p, region.bounds),
    )
  )
    return Response.json(
      { error: "Keep the analysis area inside the city study boundary." },
      { status: 422 },
    );
  if (area.polygon) {
    const ring = area.polygon;
    const turn = (a: number[], b: number[], c: number[]) =>
      (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const crosses = ring.some((a, i) =>
      ring.some((c, j) => {
        if (j <= i + 1 || (i === 0 && j === ring.length - 1)) return false;
        const b = ring[(i + 1) % ring.length],
          d = ring[(j + 1) % ring.length];
        return (
          turn(a, b, c) * turn(a, b, d) <= 0 &&
          turn(c, d, a) * turn(c, d, b) <= 0
        );
      }),
    );
    if (
      crosses ||
      Math.abs(
        ring.reduce(
          (s, p, i) => s + turn(area.point, p, ring[(i + 1) % ring.length]),
          0,
        ),
      ) < 0.00000001
    )
      return Response.json(
        { error: "Choose a larger boundary without crossing edges." },
        { status: 422 },
      );
  }
  try {
    return withCity(city, () => Response.json(discover(area)));
  } catch (error) {
    console.error(error);
    return Response.json(
      { error: "The discovery dataset could not be loaded." },
      { status: 503 },
    );
  }
}
