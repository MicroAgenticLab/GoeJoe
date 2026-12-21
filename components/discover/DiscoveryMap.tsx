"use client";
import ReportMap from "../ReportMap";
import MapLegend from "../MapLegend";
import BuildingView, { buildingHit } from "../BuildingView";
import { useState, useEffect, useRef } from "react";
import * as ml from "maplibre-gl";
import circle from "@turf/circle";
import { collection, feature, pt } from "@/lib/browser";
import type { Area, Discovery, Concept } from "@/lib/discovery/market";
import type { XY } from "@/lib/model";
import { Maximize, SquareDashedMousePointer, Pentagon } from "lucide-react";
export type City = {
  id: string;
  name: string;
  center: XY;
  bounds: number[];
  revision: string;
  areas: { name: string; point: XY }[];
  release: string;
};
type Props = {
  compact?: boolean;
  pins?: { point: XY; role: string }[];
  city: City;
  area: Area;
  result: Discovery | null;
  category?: Concept;
  building: string;
  onBuilding: (id: string) => void;
  onArea: (area: Area) => void;
};
export default function DiscoveryMap(props: Props) {
  const container = useRef<HTMLDivElement>(null),
    view = useRef<ml.Map | null>(null),
    latest = useRef(props);
  latest.current = props;
  const [ready, setReady] = useState(false),
    [drawing, setDrawing] = useState(false),
    [vertices, setVertices] = useState<XY[]>([]),
    [error, setError] = useState(false);
  const draw = useRef(false);
  draw.current = drawing;
  const { city, area, building, result, category } = props;
  useEffect(() => {
    if (!container.current) return;
    ml.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
    let m: ml.Map;
    try {
      m = new ml.Map({
        container: container.current,
        center: area.point,
        zoom: 13,
        attributionControl: false,
        style: {
          version: 8,
          glyphs: location.origin + "/fonts/{fontstack}/{range}.pbf",
          sources: {},
          layers: [
            {
              id: "paper",
              type: "background",
              paint: { "background-color": "#f1f0e9" },
            },
          ],
        },
      });
    } catch {
      setError(true);
      return;
    }
    view.current = m;
    m.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
    m.on("load", () => {
      for (const group of ["base", "buildings"])
        m.addSource(group, {
          type: "vector",
          tiles: [
            location.origin +
              "/tiles/" +
              city.revision +
              "/" +
              group +
              "/{z}/{x}/{y}.pbf",
          ],
          minzoom: 10,
          maxzoom: 14,
        });
      m.addLayer({
        id: "context",
        type: "fill",
        source: "base",
        "source-layer": "context",
        paint: {
          "fill-color": [
            "match",
            ["get", "kind"],
            "water",
            "#a4d4db",
            "#cbdcc4",
          ],
        },
      });
      m.addLayer({
        id: "buildings",
        type: "fill",
        source: "buildings",
        "source-layer": "buildings",
        paint: { "fill-color": "#d8d8ce" },
      });
      m.addLayer({
        id: "road",
        type: "line",
        source: "base",
        "source-layer": "roads",
        paint: {
          "line-color": "#ffffff",
          "line-width": ["interpolate", ["linear"], ["zoom"], 10, 1, 17, 7],
        },
      });
      m.addLayer({
        id: "names",
        type: "symbol",
        source: "base",
        "source-layer": "roads",
        minzoom: 13,
        layout: {
          "symbol-placement": "line",
          "text-field": ["get", "name"],
          "text-font": ["Noto Sans Regular"],
          "text-size": 10,
        },
        paint: {
          "text-color": "#68766e",
          "text-halo-color": "#fff",
          "text-halo-width": 1,
        },
      });
      for (const id of ["area", "structures", "markers", "sketch"])
        m.addSource(id, { type: "geojson", data: collection() });
      m.addLayer({
        id: "area-fill",
        type: "fill",
        source: "area",
        paint: { "fill-color": "#367c69", "fill-opacity": 0.075 },
      });
      m.addLayer({
        id: "area-line",
        type: "line",
        source: "area",
        paint: {
          "line-color": "#377e6d",
          "line-width": 2,
          "line-dasharray": [3, 2],
        },
      });
      m.addLayer({
        id: "sites",
        type: "line",
        source: "structures",
        paint: {
          "line-color": ["case", ["get", "selected"], "#7549ae", "#187a53"],
          "line-width": 3,
        },
      });
      for (const role of ["Competitor", "Complementary"]) {
        const color = role === "Competitor" ? "#c76929" : "#3885ae";
        m.addSource(role, {
          type: "geojson",
          data: collection(),
          cluster: true,
          clusterRadius: 28,
          clusterMaxZoom: 14,
        });
        m.addLayer({
          id: role,
          source: role,
          type: "circle",
          paint: {
            "circle-radius": ["case", ["has", "point_count"], 10, 3.6],
            "circle-color": color,
            "circle-stroke-color": "white",
            "circle-stroke-width": 1,
          },
        });
        m.addLayer({
          id: role + "-counts",
          source: role,
          type: "symbol",
          filter: ["has", "point_count"],
          layout: {
            "text-field": ["to-string", ["get", "point_count_abbreviated"]],
            "text-font": ["Noto Sans Regular"],
            "text-size": 10,
            "text-allow-overlap": true,
          },
          paint: { "text-color": "#fff" },
        });
      }
      m.addLayer({
        id: "markers",
        type: "circle",
        source: "markers",
        paint: {
          "circle-radius": [
            "match",
            ["get", "role"],
            "Selected",
            8,
            "Building",
            6,
            3.6,
          ],
          "circle-color": [
            "match",
            ["get", "role"],
            "Hypothetical",
            "#843bb6",
            "Building",
            "#257853",
            "Selected",
            "#7549ae",
            "Competitor",
            "#c76929",
            "#3885ae",
          ],
          "circle-stroke-width": 1,
          "circle-stroke-color": "white",
        },
      });
      m.addLayer({
        id: "sketch",
        type: "line",
        source: "sketch",
        paint: { "line-color": "#4a347d", "line-width": 3 },
      });
      setReady(true);
    });
    m.on("click", (e) => {
      const p = e.lngLat.toArray() as XY;
      if (draw.current) {
        setVertices((v) => (v.length < 64 ? [...v, p] : v));
        return;
      }
      const hit = m.getLayer("markers")
        ? m
            .queryRenderedFeatures(e.point, { layers: ["markers"] })
            .find((f) => f.properties.site)
        : null;
      if (hit) {
        latest.current.onBuilding(String(hit.properties.site));
        return;
      }
      const cluster =
        m.getLayer("Competitor") &&
        m
          .queryRenderedFeatures(e.point, {
            layers: ["Competitor", "Complementary"],
          })
          .find((f) => f.properties.cluster);
      if (cluster) {
        m.easeTo({ center: p, zoom: m.getZoom() + 1.5 });
        return;
      }
      if (buildingHit(m, e)) return;
      latest.current.onArea({ point: p, radius: latest.current.area.radius });
    });
    const observer = new ResizeObserver(() => m.resize());
    observer.observe(container.current);
    return () => {
      observer.disconnect();
      m.remove();
      view.current = null;
    };
    // Each city mounts its own map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const m = view.current;
    if (!ready || !m) return;
    const layer = (id: string) => m.getSource(id) as ml.GeoJSONSource;
    layer("area").setData(
      area.polygon
        ? feature(
            {
              type: "Polygon",
              coordinates: [[...area.polygon, area.polygon[0]]],
            },
            {},
          )
        : circle(area.point, area.radius, { units: "miles" }),
    );
    layer("sketch").setData(
      vertices.length > 1
        ? feature({ type: "LineString", coordinates: vertices }, {})
        : collection(),
    );
    const op = result?.opportunities.find((o) => o.category === category),
      sites = op ? result!.buildings : [];
    layer("structures").setData(
      collection(
        sites.map((b) => feature(b.geometry, { selected: b.id === building })),
      ),
    );
    for (const role of ["Competitor", "Complementary"]) {
      layer(role).setData(
        collection(
          (op?.points ?? [])
            .filter((p) => p.role === role)
            .map((p) => pt(p.point, {})),
        ),
      );
    }
    layer("markers").setData(
      collection([
        ...(props.pins ?? []).map((p) => pt(p.point, { role: p.role })),
        ...sites.map((b) =>
          pt(b.point, {
            role: b.id === building ? "Selected" : "Building",
            site: b.id,
          }),
        ),
      ]),
    );
  }, [ready, area, result, category, building, vertices, props.pins]);
  useEffect(() => {
    const b = result?.buildings.find((b) => b.id === building);
    if (b) view.current?.easeTo({ center: b.point, zoom: 17 });
  }, [building, result]);
  useEffect(() => {
    view.current?.easeTo({
      center: area.point,
      zoom: Math.min(15, 13 - Math.log2(area.radius)),
    });
  }, [area]);
  function apply(points: XY[]) {
    props.onArea({
      point: points.reduce<XY>(
        (s, p) => [s[0] + p[0] / points.length, s[1] + p[1] / points.length],
        [0, 0],
      ),
      radius: area.radius,
      polygon: points,
    });
    setDrawing(false);
    setVertices([]);
  }
  return (
    <section className="dna-map" aria-label="Market discovery map">
      <div className="dna-canvas" ref={container} />
      {!props.compact && <MapLegend study discovery />}
      {ready && !props.compact && (
        <BuildingView
          overhead
          opportunityFocus={
            result?.buildings.find((b) => b.id === building)?.point
          }
          map={view.current}
          city={city.id}
          category={category ?? "coffee_shop"}
          selectedId={building}
          focus={
            result?.buildings.find((b) => b.id === building)?.point ??
            area.point
          }
          skipPick={drawing}
          onPick={(id) => {
            if (result?.buildings.some((b) => b.id === id))
              props.onBuilding(id);
          }}
          onAnalyze={(point, id) =>
            result?.buildings.some((b) => b.id === id)
              ? props.onBuilding(id)
              : props.onArea({ point, radius: area.radius })
          }
        />
      )}
      {error && (
        <div className="model-fallback">
          <ReportMap
            points={[
              ...(result?.opportunities.find((o) => o.category === category)
                ?.points ?? []),
              { point: area.point, role: "Site" },
            ]}
          />
          <p>2D overview. Use the area controls to continue.</p>
        </div>
      )}
      {!props.compact && (
        <div className="map-actions">
          <button
            title="Draw boundary"
            onClick={() => {
              setDrawing(!drawing);
              setVertices([]);
            }}
          >
            <Pentagon size={16} />
            {drawing ? "Cancel" : "Draw area"}
          </button>
          {drawing ? (
            <button
              disabled={vertices.length < 3}
              onClick={() => apply(vertices)}
            >
              Use boundary ({vertices.length})
            </button>
          ) : (
            <button
              title="Analyze visible study area"
              onClick={() => {
                const bounds = view.current?.getBounds();
                if (!bounds) return;
                const [w, s, e, n] = city.bounds,
                  a = Math.max(w, bounds.getWest()),
                  b = Math.max(s, bounds.getSouth()),
                  c = Math.min(e, bounds.getEast()),
                  d = Math.min(n, bounds.getNorth());
                if (a < c && b < d)
                  apply([
                    [a, b],
                    [c, b],
                    [c, d],
                    [a, d],
                  ]);
              }}
            >
              <SquareDashedMousePointer size={16} />
              Visible area
            </button>
          )}
          <button
            aria-label="Fullscreen discovery map"
            onClick={(e) =>
              document.fullscreenElement
                ? document.exitFullscreen()
                : e.currentTarget.closest("section")?.requestFullscreen()
            }
          >
            <Maximize size={16} />
          </button>
        </div>
      )}
      <small className="dna-credit">© Overture Maps contributors</small>
    </section>
  );
}
