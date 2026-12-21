"use client";
import ReportMap from "./ReportMap";
import BuildingView from "./BuildingView";
import { useRef, useEffect, useState } from "react";
import * as ml from "maplibre-gl";
import type { MultiPolygon } from "geojson";
import type { USCity } from "@/lib/us-cities";
import type { Anchor } from "@/lib/site-anchors";
import type { CityArea } from "@/lib/city-areas";
import { collection, pt } from "@/lib/browser";

type Props = {
  city: USCity;
  streetCenter: [number, number];
  openBuildings: boolean;
  outline: MultiPolygon | null;
  areas: CityArea[];
  topAreas: number[];
  sites: (Anchor | null)[];
  category: number;
  concept: string;
  selected: number | null;
  onSelect: (index: number | null) => void;
};
export default function NationalMap({
  city,
  streetCenter,
  openBuildings,
  outline,
  areas,
  topAreas,
  sites,
  category,
  concept,
  selected,
  onSelect,
}: Props) {
  const host = useRef<HTMLDivElement>(null),
    view = useRef<ml.Map | null>(null),
    fit = useRef<() => void>(() => {});
  const [ready, setReady] = useState(false),
    [error, setError] = useState(false);
  const callback = useRef(onSelect);
  useEffect(() => {
    callback.current = onSelect;
  }, [onSelect]);
  useEffect(() => {
    if (!host.current) return;
    setReady(false);
    setError(false);
    ml.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
    const bounds = new ml.LngLatBounds();
    for (const polygon of outline?.coordinates ?? [])
      for (const [lng, lat] of polygon[0]) {
        // Keep both sides of an Aleutian boundary in the same world copy.
        bounds.extend([
          lng + 360 * Math.round((city.point[0] - lng) / 360),
          lat,
        ]);
      }
    // Allow room around the municipal outline for the five-kilometer band.
    if (!bounds.isEmpty()) {
      const ne = bounds.getNorthEast(),
        sw = bounds.getSouthWest();
      const dx =
        0.05 / Math.max(0.2, Math.cos((city.point[1] * Math.PI) / 180));
      bounds.extend([ne.lng + dx, ne.lat + 0.05]);
      bounds.extend([sw.lng - dx, sw.lat - 0.05]);
    }
    let m: ml.Map;
    try {
      m = new ml.Map({
        container: host.current,
        center: openBuildings ? streetCenter : city.point,
        zoom: openBuildings ? 16 : 11,
        ...(openBuildings || bounds.isEmpty()
          ? {}
          : { bounds, fitBoundsOptions: { padding: 32, maxZoom: 15 } }),
        style: {
          version: 8,
          glyphs: location.origin + "/fonts/{fontstack}/{range}.pbf",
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
    view.current = m;
    if (!outline)
      new ml.Marker({ color: "#18724f" }).setLngLat(city.point).addTo(m);
    fit.current = () => {
      if (!bounds.isEmpty())
        m.fitBounds(bounds, { padding: 32, maxZoom: 15, duration: 300 });
      else m.easeTo({ center: city.point, zoom: 11 });
    };
    m.addControl(new ml.NavigationControl({ showCompass: false }));
    m.on("style.load", () => {
      if (outline) {
        m.addSource("place", {
          type: "geojson",
          data: { type: "Feature", properties: {}, geometry: outline },
        });
        m.addLayer({
          id: "city-fill",
          type: "fill",
          source: "place",
          paint: { "fill-color": "#218866", "fill-opacity": 0.08 },
        });
        m.addLayer({
          id: "city-border",
          type: "line",
          source: "place",
          paint: { "line-color": "#18724f", "line-width": 2 },
        });
      }
      m.addSource("areas", { type: "geojson", data: collection() });
      m.addLayer({
        id: "area-points",
        type: "circle",
        source: "areas",
        paint: {
          "circle-radius": [
            "interpolate",
            ["linear"],
            ["get", "count"],
            0,
            3,
            10,
            5,
            50,
            8,
            200,
            11,
          ],
          "circle-color": [
            "case",
            ["get", "active"],
            "#7842ac",
            ["==", ["get", "count"], 0],
            "#73857d",
            "#167451",
          ],
          "circle-stroke-color": "white",
          "circle-stroke-width": 1,
        },
      });
      m.addLayer({
        id: "area-rank",
        type: "symbol",
        source: "areas",
        filter: [">", ["get", "rank"], 0],
        layout: {
          "symbol-placement": "point",
          "symbol-height-offset": ["get", "roof"],
          "text-field": ["to-string", ["get", "rank"]],
          "text-font": ["Noto Sans Regular"],
          "text-size": 12,
          "text-allow-overlap": true,
        },
        paint: {
          "text-color": "#fff",
          "text-halo-color": "#175b42",
          "text-halo-width": 2,
        },
      });
      m.on("click", ["area-points", "area-rank"], (e) => {
        const index = e.features?.[0]?.properties.index;
        if (typeof index === "number") callback.current(index);
      });
      m.on("mouseenter", "area-points", () => {
        m.getCanvas().style.cursor = "pointer";
      });
      m.on("mouseleave", "area-points", () => {
        m.getCanvas().style.cursor = "";
      });
      setReady(true);
    });
    const observer = new ResizeObserver(() => m.resize());
    observer.observe(host.current);
    return () => {
      observer.disconnect();
      m.remove();
      view.current = null;
    };
  }, [city, outline, openBuildings, streetCenter]);
  useEffect(() => {
    if (!ready || !view.current) return;
    const source = view.current.getSource("areas") as
      ml.GeoJSONSource | undefined;
    source?.setData(
      collection(
        areas.map((a, i) => {
          const rank = topAreas.indexOf(i) + 1;
          const site = rank ? sites[i] : null;
          return pt(site ? [site[0], site[1]] : [a[2], a[3]], {
            index: i,
            count: a[5 + category],
            active: i === selected,
            rank: site ? rank : 0,
            roof: site?.[2] ?? 0,
          });
        }),
      ),
    );
  }, [ready, areas, category, selected, topAreas, sites]);
  useEffect(() => {
    if (selected === null) return;
    const a = areas[selected];
    const site = sites[selected];
    if (a)
      view.current?.easeTo({
        center: site ? [site[0], site[1]] : [a[2], a[3]],
        zoom: Math.max(view.current.getZoom(), site ? 16 : 12),
      });
  }, [areas, selected, sites]);
  return (
    <div className="national-map">
      <div className="model-map-host">
        <div
          ref={host}
          aria-label={"Map of " + city.name + ", " + city.state}
          style={{ height: error ? 0 : "clamp(260px,59vh,720px)" }}
        />
        {ready && (
          <BuildingView
            city={city.id}
            map={view.current}
            cityCenter={streetCenter}
            category={concept}
            selectedId={selected === null ? undefined : sites[selected]?.[3]}
            focus={
              selected === null
                ? undefined
                : [
                    sites[selected]?.[0] ?? areas[selected][2],
                    sites[selected]?.[1] ?? areas[selected][3],
                  ]
            }
            onAnalyze={(p) => {
              const i = areas.findIndex(
                (a) =>
                  a[0] === Math.floor(p[0] * 40) &&
                  a[1] === Math.floor(p[1] * 40),
              );
              if (i >= 0) onSelect(i);
              else onSelect(null);
            }}
          />
        )}
      </div>
      {error && (
        <>
          <ReportMap
            points={areas.map((a) => ({ point: [a[2], a[3]], role: "Site" }))}
          />
          <p>2D overview. Select a market area from the list.</p>
        </>
      )}
      <div className="city-map-footer">
        <small>
          Green · selected business type present　Gray · other businesses only
        </small>
        <button
          className="outline"
          onClick={() => {
            onSelect(null);
            fit.current();
          }}
        >
          Show whole city
        </button>
      </div>
      <small>
        Boundary · U.S. Census Bureau　Business locations · Overture Maps
      </small>
    </div>
  );
}
