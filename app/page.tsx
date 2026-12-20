import { siteAnchors } from "@/lib/site-anchors";
import { cityAreas } from "@/lib/city-areas";
import NationalWorkspace from "@/components/NationalWorkspace";
import {
  usCity,
  countyMarket,
  cityMarket,
  placeOutline,
} from "@/lib/us-cities";
import CityHost from "@/components/CityHost";
import { availableCities, withCity } from "@/lib/region";
import { metadata, asset } from "@/lib/data";
import { analyze } from "@/lib/analysis";
import { preferences, sharedPoint } from "@/lib/workspace-link";
import { withinBounds } from "@/lib/spatial";
import { categories } from "@/config/categories";
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(await searchParams))
    if (typeof v === "string") q.set(k, v);
  const id = q.get("city") ?? "austin",
    available = availableCities().map((c) => c.id),
    prefs = preferences(q);
  const base = { id, available, prefs };
  const national =
    (!available.includes(id) ||
      (q.get("coverage") !== "study" &&
        !q.has("point") &&
        !q.has("release"))) &&
    usCity(id);
  if (national)
    return (
      <NationalWorkspace
        key={id}
        city={national}
        prefs={prefs}
        outline={placeOutline(national)}
        sites={siteAnchors(national.id)}
        areas={cityAreas(national)}
        fringe={cityAreas(national, "outskirts")}
        detailed={available.includes(id)}
        profile={cityMarket(national)}
        market={countyMarket(national)}
        discover={false}
      />
    );
  if (!available.includes(id))
    return (
      <CityHost
        {...base}
        issue="The requested city dataset is unavailable. Choose an available city."
      />
    );
  const result = withCity(id, () => {
    try {
      const meta = metadata(),
        point = sharedPoint(q),
        taxonomy = asset("categories"),
        options = Object.keys(categories).filter((k) =>
          Object.hasOwn(taxonomy, k),
        );
      if (!options.includes(prefs.category)) prefs.category = options[0];
      if (q.has("point") && (!point || !withinBounds(point, meta.bounds)))
        return {
          issue:
            "The shared point is outside this dataset. Choose a city to start again.",
        };
      if (q.has("release") && q.get("release") !== meta.release)
        return {
          meta,
          point,
          issue:
            "The shared release " +
            q.get("release") +
            " is unavailable. Confirm before recalculating this analysis.",
        };
      return {
        meta,
        point,
        options,
        initial: analyze(
          prefs.category,
          prefs.radius,
          prefs.weights,
          point ? [{ point, name: "" }] : [],
        ),
      };
    } catch {
      return {
        issue:
          "The regional data could not load. Choose another city or reload.",
      };
    }
  });
  return <CityHost {...base} {...result} />;
}
