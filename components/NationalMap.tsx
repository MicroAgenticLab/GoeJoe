"use client";
import { useRef, useEffect, useState } from "react";
import * as ml from "maplibre-gl";
import type { USCity } from "@/lib/us-cities";
export default function NationalMap({ city }: { city: USCity }) {
  const host = useRef<HTMLDivElement>(null),
    [error, setError] = useState(false);
  useEffect(() => {
    if (!host.current) return;
    setError(false);
    const controller = new AbortController();
    ml.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
    let map: ml.Map;
    try {
      map = new ml.Map({
        container: host.current,
        center: city.point,
        zoom: 11,
        style: {
          version: 8,
          sources: {
            streets: {
              type: "raster",
              tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
              tileSize: 256,
              maxzoom: 19,
              attribution:
                '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
            },
          },
          layers: [
            {
              id: "paper",
              type: "background",
              paint: { "background-color": "#eaf0ea" },
            },
            { id: "streets", type: "raster", source: "streets" },
          ],
        },
      });
    } catch {
      setError(true);
      return;
    }
    new ml.Marker({ color: "#18724f" }).setLngLat(city.point).addTo(map);
    map.addControl(new ml.NavigationControl({ showCompass: false }));
    map.once("load", async () => {
      try {
        const res = await fetch(
          "/api/cities?id=" + encodeURIComponent(city.id),
          { signal: controller.signal },
        );
        const geometry = await res.json();
        if (controller.signal.aborted || !geometry) return;
        map.addSource("place", {
          type: "geojson",
          data: { type: "Feature", properties: {}, geometry },
        });
        map.addLayer({
          id: "city-fill",
          type: "fill",
          source: "place",
          paint: { "fill-color": "#218866", "fill-opacity": 0.1 },
        });
        map.addLayer({
          id: "city-border",
          type: "line",
          source: "place",
          paint: { "line-color": "#18724f", "line-width": 2 },
        });
      } catch {
        /* The city reference point remains available offline. */
      }
    });
    const observer = new ResizeObserver(() => map.resize());
    observer.observe(host.current);
    return () => {
      controller.abort();
      observer.disconnect();
      map.remove();
    };
  }, [city]);
  return (
    <div className="national-map">
      <div
        ref={host}
        aria-label={"Map of " + city.name + ", " + city.state}
        style={{ height: "clamp(220px,55vh,650px)" }}
      />
      {error && <p>Interactive map unavailable on this device.</p>}
      <a
        href={
          "https://www.openstreetmap.org/?mlat=" +
          city.point[1] +
          "&mlon=" +
          city.point[0] +
          "#map=13/" +
          city.point[1] +
          "/" +
          city.point[0]
        }
      >
        View {city.name} on OpenStreetMap
      </a>
    </div>
  );
}
