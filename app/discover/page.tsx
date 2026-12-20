import { siteAnchors } from "@/lib/site-anchors";
import { cityAreas } from "@/lib/city-areas";
import NationalWorkspace from "@/components/NationalWorkspace";
import {
  usCity,
  countyMarket,
  cityMarket,
  placeOutline,
} from "@/lib/us-cities";
import Workspace from "@/components/discover/DiscoveryWorkspace";
import { availableCities, withCity } from "@/lib/region";
import { metadata as manifest, asset } from "@/lib/data";
import { readFileSync } from "node:fs";
import { cityRoot } from "@/lib/region";
import type { XY } from "@/lib/model";
export const metadata = { title: "Discover opportunities | GeoJeo" };
export const dynamic = "force-dynamic";
export default async function DiscoverPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const q = await searchParams;
  const id = q.city ?? "austin";
  const detailed = availableCities().some((c) => c.id === id);
  if (
    typeof id === "string" &&
    (!detailed || (q.coverage !== "study" && !q.area && !q.run))
  ) {
    const city = usCity(id);
    if (city)
      return (
        <NationalWorkspace
          key={id}
          city={city}
          outline={placeOutline(city)}
          sites={siteAnchors(city.id)}
          areas={cityAreas(city)}
          fringe={cityAreas(city, "outskirts")}
          detailed={detailed}
          profile={cityMarket(city)}
          market={countyMarket(city)}
          discover
        />
      );
    return (
      <p>
        Unknown city. <a href="/discover">Choose a city</a>
      </p>
    );
  }

  const cities = availableCities().map((c) =>
    withCity(c.id, () => {
      const data = manifest();
      const features = c.labels
        ? JSON.parse(readFileSync(cityRoot() + "/neighborhoods.json", "utf8"))
            .features
        : asset("boundaries").features;
      const areas: { name: string; point: XY }[] = [];
      for (const f of features) {
        const center = f.properties.center;
        if (
          center &&
          f.properties.name &&
          center[0] >= c.bounds[0] &&
          center[0] <= c.bounds[2] &&
          center[1] >= c.bounds[1] &&
          center[1] <= c.bounds[3]
        )
          areas.push({ name: f.properties.name, point: center });
      }
      return {
        id: c.id,
        name: c.name,
        center: c.center as XY,
        bounds: c.bounds,
        revision: ["roads", "context", "buildings"]
          .map((k) => data.assets[k].split(".")[1])
          .join("-"),
        areas,
        release: data.release,
      };
    }),
  );
  return <Workspace cities={cities} />;
}
