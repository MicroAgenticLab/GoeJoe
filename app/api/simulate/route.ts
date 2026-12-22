import { readInput, apiError } from "@/lib/api-request";
import { availableCities, withCity } from "@/lib/region";
import { simulate } from "@/lib/simulate";
import { scenarioInput } from "@/lib/scenario";

export async function POST(req: Request) {
  const data = await readInput(req, scenarioInput, "Invalid scenario parameters.");
  if (data.response) return data.response;
  if (!availableCities().some((c) => c.id === data.data.city))
    return Response.json(
      { error: "Detailed simulation requires a regional extract." },
      { status: 404 },
    );
  try {
    return Response.json(withCity(data.data.city, () => simulate(data.data)));
  } catch (err) {
    if (err instanceof RangeError)
      return Response.json({ error: err.message }, { status: 422 });
    console.error(err);
    return apiError(503, "The regional simulation dataset is unavailable.");
  }
}
