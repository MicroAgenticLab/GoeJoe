"use client";
import ReportMap from "./ReportMap";
import BuildingView, { buildingHit } from "./BuildingView";
import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, MapLayerMouseEvent } from "maplibre-gl";
import { cellToBoundary } from "h3-js";
import catalog from "@/config/cities.json";
import circle from "@turf/circle";
import {
  Plus,
  Scan,
  Expand,
  Minimize2,
  Search,
  Minus,
  LocateFixed,
  Layers3,
  Check,
  Maximize,
  Hexagon,
  Navigation2,
  Pencil,
  Undo2,
  X,
} from "lucide-react";
import { collection, feature, pt, type Layers } from "@/lib/browser";
import type {
  Payload,
  DatasetMetadata,
  XY,
  AnalysisLocation,
} from "@/lib/model";
type Props = {
  cityId: string;
  hovered: string | null;
  full: boolean;
  toggleFull: () => void;
  onVisibleArea: (p: XY[]) => void;
  meta: DatasetMetadata;
  data: Payload;
  category: string;
  radius: number;
  selected: AnalysisLocation | null;
  onPoint: (p: XY, name?: string) => void;
  onBusiness: (id: string) => void;
  layers: Layers;
  setLayers: (v: Layers) => void;
  polygon: XY[];
  setPolygon: (v: XY[]) => void;
  draw: boolean;
  setDraw: (v: boolean) => void;
  onError: (v: string) => void;
  focus: AnalysisLocation | null;
  dark: boolean;
};
const font = ["Noto Sans Regular"];
const layerLabels: Record<keyof Layers, string> = {
  opportunity: "Opportunity zones",
  competitors: "Competitors",
  partners: "Complementary businesses",
  activity: "Commercial activity heatmap",
  other: "Other mapped places",
  buildings: "Building footprints",
  boundaries: "Study boundary",
};
export default function MapView(props: Props) {
  const container = useRef<HTMLDivElement>(null),
    map = useRef<maplibregl.Map | null>(null),
    latest = useRef(props);
  latest.current = props;
  const [ready, setReady] = useState(false),
    [menu, setMenu] = useState(false),
    [failure, setFailure] = useState(false);
  const city = catalog.find((c) => c.id === props.cityId)!;
  const [moved, setMoved] = useState(false);
  const reset = () => {
    const m = map.current;
    if (m) {
      const b = props.meta.bounds;
      m.fitBounds(
        [
          [b[0], b[1]],
          [b[2], b[3]],
        ],
        { padding: 36, duration: 500, maxZoom: 13 },
      );
    }
  };
  useEffect(() => {
    if (!container.current) return;
    let m: maplibregl.Map;
    maplibregl.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
    try {
      m = new maplibregl.Map({
        container: container.current,
        center: city.center as XY,
        zoom: city.zoom,
        minZoom: 10,
        maxZoom: 18,
        maxBounds: [
          [props.meta.bounds[0] - 0.08, props.meta.bounds[1] - 0.07],
          [props.meta.bounds[2] + 0.08, props.meta.bounds[3] + 0.07],
        ],
        attributionControl: false,
        style: {
          version: 8,
          glyphs: location.origin + "/fonts/{fontstack}/{range}.pbf",
          sources: {},
          layers: [
            {
              id: "paper",
              type: "background",
              paint: { "background-color": "#eaece6" },
            },
          ],
        },
      });
    } catch {
      setFailure(true);
      return;
    }
    map.current = m;
    m.on("dragend", () => setMoved(true));
    m.on("zoomend", (e) => {
      if (e.originalEvent) setMoved(true);
    });
    m.on("idle", () => {
      if (
        container.current &&
        m.getLayer("rank-dot") &&
        m.isSourceLoaded("ranks")
      )
        container.current.dataset.rendered = "true";
    });
    const ob = new ResizeObserver(() => m.resize());
    ob.observe(container.current);
    let alive = true;
    m.on("load", async () => {
      try {
        const areas = city.labels
          ? await fetch(city.labels).then((r) => r.json())
          : {
              features: [
                { properties: { center: city.center, name: city.name } },
              ],
            };
        const administrative = props.meta.assets.administrative
          ? await fetch("/api/explore?boundary=1&city=" + props.cityId).then(
              (r) => r.json(),
            )
          : null;
        if (!alive) return;
        const source = (id: string, data = collection()) =>
          m.addSource(id, { type: "geojson", data });
        const revision = ["roads", "context", "buildings"]
          .map((key) => props.meta.assets[key].split(".")[1])
          .join("-");
        const [w, s, e, n] = props.meta.bounds;
        for (const group of ["base", "buildings"])
          m.addSource(group, {
            type: "vector",
            tiles: [
              location.origin +
                "/tiles/" +
                revision +
                "/" +
                group +
                "/{z}/{x}/{y}.pbf",
            ],
            minzoom: 10,
            maxzoom: 14,
            bounds: [w - 0.1, s - 0.08, e + 0.1, n + 0.08],
          });
        source("zones");
        source("ranks");
        source("selected");
        source("radius");
        source("draw");
        source("boundary");
        source(
          "labels",
          collection(
            areas.features.map(
              (f: { properties: { center: XY; name: string } }) =>
                pt(f.properties.center, {
                  name: f.properties.name.toUpperCase(),
                }),
            ),
          ),
        );
        const b = props.meta.bounds;
        (m.getSource("boundary") as GeoJSONSource).setData(
          administrative ??
            feature(
              {
                type: "Polygon",
                coordinates: [
                  [
                    [b[0], b[1]],
                    [b[2], b[1]],
                    [b[2], b[3]],
                    [b[0], b[3]],
                    [b[0], b[1]],
                  ],
                ],
              },
              {},
            ),
        );
        m.addLayer({
          id: "land",
          type: "fill",
          source: "base",
          "source-layer": "context",
          paint: {
            "fill-color": [
              "match",
              ["get", "kind"],
              "water",
              "#a9d5da",
              "#bed9b6",
            ],
          },
        });
        m.addLayer({
          id: "footprints",
          type: "fill",
          source: "buildings",
          "source-layer": "buildings",
          layout: { visibility: "none" },
          paint: { "fill-color": "#bac2b7", "fill-opacity": 0.65 },
        });
        m.addLayer({
          id: "road-outline",
          type: "line",
          source: "base",
          "source-layer": "roads",
          paint: {
            "line-color": "#ccd1c9",
            "line-width": [
              "interpolate",
              ["linear"],
              ["zoom"],
              10,
              1.4,
              13,
              3.6,
              16,
              10,
            ],
          },
        });
        m.addLayer({
          id: "streets",
          type: "line",
          source: "base",
          "source-layer": "roads",
          paint: {
            "line-color": "#fffefa",
            "line-width": [
              "interpolate",
              ["linear"],
              ["zoom"],
              10,
              0.7,
              13,
              2.2,
              16,
              8,
            ],
          },
        });
        m.addLayer({
          id: "highways",
          type: "line",
          source: "base",
          "source-layer": "roads",
          filter: [
            "in",
            ["get", "kind"],
            ["literal", ["motorway", "trunk", "primary"]],
          ],
          paint: {
            "line-color": "#e5cb93",
            "line-width": [
              "interpolate",
              ["linear"],
              ["zoom"],
              10,
              1.5,
              13,
              3.8,
              16,
              9,
            ],
          },
        });
        m.addLayer({
          id: "major-label",
          type: "symbol",
          source: "base",
          "source-layer": "roads",
          minzoom: 12.3,
          filter: [
            "in",
            ["get", "kind"],
            ["literal", ["motorway", "trunk", "primary", "secondary"]],
          ],
          layout: {
            "symbol-placement": "line",
            "symbol-spacing": 230,
            "text-field": ["get", "name"],
            "text-font": font,
            "text-size": 10,
          },
          paint: {
            "text-color": "#737c76",
            "text-halo-color": "#fbfaf4",
            "text-halo-width": 1.4,
          },
        });
        m.addLayer({
          id: "zones-fill",
          type: "fill",
          source: "zones",
          paint: {
            "fill-color": "#3ca979",
            "fill-opacity": [
              "interpolate",
              ["linear"],
              ["get", "score"],
              35,
              0,
              55,
              0.04,
              70,
              0.23,
              85,
              0.34,
              100,
              0.48,
            ],
          },
        });
        m.addLayer({
          id: "zones-line",
          type: "line",
          source: "zones",
          filter: [">=", ["get", "score"], 62],
          paint: {
            "line-color": "#4d9679",
            "line-opacity": 0.45,
            "line-width": 1,
          },
        });
        m.addLayer({
          id: "study-line",
          type: "line",
          source: "boundary",
          paint: {
            "line-color": "#537969",
            "line-width": 1.5,
            "line-dasharray": [4, 4],
          },
        });
        m.addLayer({
          id: "radius-fill",
          type: "fill",
          source: "radius",
          paint: { "fill-color": "#9873b2", "fill-opacity": 0.07 },
        });
        m.addLayer({
          id: "radius-line",
          type: "line",
          source: "radius",
          paint: {
            "line-color": "#8f72a6",
            "line-dasharray": [3, 4],
            "line-width": 1.4,
          },
        });
        m.addSource("activity", { type: "geojson", data: collection() });
        m.addLayer({
          id: "heat",
          source: "activity",
          type: "heatmap",
          paint: { "heatmap-radius": 23, "heatmap-opacity": 0.55 },
        });
        for (const [id, color] of [
          ["other", "#89938c"],
          ["competitors", "#db8058"],
          ["partners", "#4b8ead"],
        ]) {
          m.addSource(id, {
            type: "geojson",
            data: collection(),
            cluster: true,
            clusterRadius: 25,
            clusterMaxZoom: 13,
          });
          m.addLayer({
            id,
            source: id,
            type: "circle",
            paint: {
              "circle-color": id === "partners" ? "#f7fcff" : color,
              "circle-radius": [
                "case",
                [">=", ["coalesce", ["get", "point_count"], 0], 5],
                8.5,
                3.8,
              ],
              "circle-stroke-width": id === "partners" ? 2 : 1.1,
              "circle-stroke-color": id === "partners" ? color : "#ffffff",
              "circle-opacity": 0.88,
            },
          });
          m.addLayer({
            id: id + "-counts",
            source: id,
            type: "symbol",
            filter: [">=", ["get", "point_count"], 5],
            layout: {
              "text-field": ["to-string", ["get", "point_count_abbreviated"]],
              "text-size": 8,
              "text-font": font,
              "text-allow-overlap": true,
            },
            paint: { "text-color": id === "partners" ? "#25647d" : "#152d30" },
          });
        }
        m.addLayer({
          id: "names",
          type: "symbol",
          source: "labels",
          layout: {
            "text-field": ["get", "name"],
            "text-font": font,
            "text-letter-spacing": 0.13,
            "text-size": ["interpolate", ["linear"], ["zoom"], 10, 9, 14, 12],
            "text-max-width": 12,
          },
          paint: {
            "text-color": "#657669",
            "text-halo-color": "#f3f3ec",
            "text-halo-width": 1.8,
          },
        });
        m.addLayer({
          id: "rank-halo",
          source: "ranks",
          type: "circle",
          paint: {
            "circle-radius": 18,
            "circle-color": "#429b76",
            "circle-opacity": 0.2,
          },
        });
        m.addLayer({
          id: "rank-dot",
          source: "ranks",
          type: "circle",
          paint: {
            "circle-radius": 12,
            "circle-color": ["case", ["get", "faded"], "#749787", "#167451"],
            "circle-stroke-color": "#fff",
            "circle-stroke-width": 2,
          },
        });
        m.addLayer({
          id: "rank-number",
          source: "ranks",
          type: "symbol",
          layout: {
            "symbol-placement": "point",
            "symbol-height-offset": ["get", "roof"],
            "text-field": ["to-string", ["get", "rank"]],
            "text-font": font,
            "text-size": 12,
            "text-allow-overlap": true,
          },
          paint: {
            "text-color": "#fff",
            "text-halo-color": "#175b42",
            "text-halo-width": 2,
          },
        });
        m.addLayer({
          id: "selected-dot",
          source: "selected",
          type: "circle",
          paint: {
            "circle-color": "#8753a2",
            "circle-radius": 15,
            "circle-opacity": 0.12,
            "circle-stroke-color": "#834f9d",
            "circle-stroke-width": 2,
          },
        });
        m.addLayer({
          id: "draw-fill",
          source: "draw",
          type: "fill",
          filter: ["==", ["geometry-type"], "Polygon"],
          paint: { "fill-color": "#57846e", "fill-opacity": 0.15 },
        });
        m.addLayer({
          id: "draw-line",
          source: "draw",
          type: "line",
          paint: { "line-color": "#245b48", "line-width": 2 },
        });
        m.addLayer({
          id: "draw-points",
          source: "draw",
          type: "circle",
          filter: ["==", ["geometry-type"], "Point"],
          paint: { "circle-radius": 4, "circle-color": "#245b48" },
        });
        setReady(true);
        reset();
      } catch {
        if (alive) setFailure(true);
      }
    });
    m.on("click", async (e: MapLayerMouseEvent) => {
      const p = latest.current,
        coords: XY = [e.lngLat.lng, e.lngLat.lat];
      if (p.draw) {
        if (p.polygon.length < 80) p.setPolygon([...p.polygon, coords]);
        return;
      }
      if (!m.getLayer("rank-dot")) return;
      const hit = m.queryRenderedFeatures(e.point, {
        layers: ["rank-number", "rank-dot", "competitors", "partners", "other"],
      })[0];
      if (hit?.source === "ranks") {
        const z = p.data.zones[Number(hit.properties.rank) - 1];
        if (z) p.onPoint(z.point, z.name);
        return;
      }
      if (hit && hit.properties.cluster) {
        const src = m.getSource(hit.source) as GeoJSONSource;
        const zoom = await src.getClusterExpansionZoom(
          hit.properties.cluster_id,
        );
        m.easeTo({
          center: (hit.geometry as GeoJSON.Point).coordinates as XY,
          zoom: zoom + 0.2,
        });
        return;
      }
      if (hit?.properties.id) {
        p.onBusiness(hit.properties.id);
        return;
      }
      if (!buildingHit(m, e)) p.onPoint(coords);
    });
    return () => {
      alive = false;
      ob.disconnect();
      m.remove();
      map.current = null;
    };
    // Map sources are keyed to the immutable regional manifest.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.meta.city, props.meta.release]);
  useEffect(() => {
    if (!ready || !map.current?.getLayer("draw-points")) return;
    const m = map.current!;
    const c = new AbortController();
    fetch("/api/explore?city=" + props.cityId + "&markers=" + props.category, {
      signal: c.signal,
    })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(
        (
          rows: {
            x: number;
            y: number;
            id: string;
            r: string;
            commercial: boolean;
          }[],
        ) => {
          for (const [id, role] of [
            ["competitors", "Competitor"],
            ["partners", "Complementary"],
            ["activity", "Other"],
            ["other", "Other"],
          ]) {
            (m.getSource(id) as GeoJSONSource).setData(
              collection(
                rows
                  .filter((p) =>
                    id === "activity" ? p.commercial : p.r === role,
                  )
                  .map((p) => pt([p.x, p.y], { id: p.id })),
              ),
            );
          }
        },
      )
      .catch(() => {
        if (!c.signal.aborted)
          latest.current.onError(
            "Business markers could not load. Refresh to retry.",
          );
      });
    return () => c.abort();
  }, [ready, props.category, props.cityId]);
  useEffect(() => {
    if (!ready || !map.current?.getLayer("draw-points")) return;
    const m = map.current!;
    const set = (
      id: string,
      data: GeoJSON.FeatureCollection | GeoJSON.Feature,
    ) => (m.getSource(id) as GeoJSONSource).setData(data);
    set(
      "zones",
      collection(
        props.data.cells.map((c) =>
          feature(
            { type: "Polygon", coordinates: [cellToBoundary(c.id, true)] },
            { score: c.score },
          ),
        ),
      ),
    );
    set(
      "ranks",
      collection(
        props.data.zones.map((r, i) =>
          pt(r.point, {
            roof: r.roof ?? 0,
            rank: i + 1,
            id: r.id,
            faded:
              !!props.selected &&
              props.selected.point.join() !== r.point.join(),
          }),
        ),
      ),
    );
    set(
      "selected",
      collection(props.selected ? [pt(props.selected.point, {})] : []),
    );
    set(
      "radius",
      props.selected
        ? circle(props.selected.point, props.radius, {
            units: "miles",
            steps: 80,
          })
        : collection(),
    );
    const pts = props.polygon;
    const fs = pts.map((p) => pt(p, {}));
    if (pts.length >= 3)
      fs.push(
        feature({ type: "Polygon", coordinates: [[...pts, pts[0]]] }, {}),
      );
    else if (pts.length === 2)
      fs.push(feature({ type: "LineString", coordinates: pts }, {}));
    set("draw", collection(fs));
  }, [ready, props.data, props.selected, props.radius, props.polygon]);
  useEffect(() => {
    if (!ready || !map.current?.getLayer("draw-points")) return;
    const m = map.current!;
    const groups = {
      opportunity: ["zones-fill", "zones-line"],
      competitors: ["competitors", "competitors-counts"],
      partners: ["partners", "partners-counts"],
      activity: ["heat"],
      other: ["other", "other-counts"],
      buildings: ["footprints"],
      boundaries: ["study-line"],
    };
    for (const key of Object.keys(groups) as (keyof Layers)[])
      for (const id of groups[key])
        m.setLayoutProperty(
          id,
          "visibility",
          props.layers[key] ? "visible" : "none",
        );
  }, [props.layers, ready, props.meta]);
  useEffect(() => {
    if (ready && props.focus)
      map.current?.easeTo({
        center: props.focus.point,
        zoom: Math.max(13, map.current.getZoom()),
        duration: 500,
      });
  }, [props.focus, ready]);
  useEffect(() => {
    const m = map.current;
    if (ready && m?.getLayer("rank-halo"))
      m.setPaintProperty("rank-halo", "circle-radius", [
        "case",
        ["==", ["get", "id"], props.hovered ?? ""],
        26,
        18,
      ]);
  }, [ready, props.hovered]);
  function fitResults() {
    const points = props.data.zones.map((z) => z.point);
    if (!points.length) return;
    const b = new maplibregl.LngLatBounds(points[0], points[0]);
    points.forEach((p) => b.extend(p));
    map.current?.fitBounds(b, { padding: 60, maxZoom: 15, duration: 450 });
  }
  function searchArea() {
    const b = map.current?.getBounds();
    if (!b) return;
    const w = b.getWest(),
      e = b.getEast(),
      s = b.getSouth(),
      n = b.getNorth();
    props.onVisibleArea([
      [w, s],
      [e, s],
      [e, n],
      [w, n],
    ]);
    setMoved(false);
  }
  return (
    <div
      data-ready={ready}
      className={"mapframe " + (props.draw ? "drawing" : "")}
    >
      <div className="mapcanvas" ref={container} />
      {ready && (
        <BuildingView
          city={props.cityId}
          map={map.current}
          category={props.category}
          selectedId={
            props.data.zones.find(
              (zone) => zone.point.join() === props.selected?.point.join(),
            )?.buildingId
          }
          focus={props.selected?.point}
          skipPick={props.draw}
          onAnalyze={(p) => props.onPoint(p)}
        />
      )}
      {failure && (
        <div className="mapfail">
          2D overview of ranked sites. Select a ranking to inspect its
          indicators.
          <ReportMap
            points={props.data.zones.map((r) => ({
              point: r.point,
              role: "Site",
            }))}
          />
        </div>
      )}
      {moved && !props.draw && (
        <button className="area-search" onClick={searchArea}>
          <Search size={14} />
          Search this area
        </button>
      )}
      <div className="map-tools">
        <button
          className="mapbtn"
          aria-label={props.full ? "Exit fullscreen map" : "Fullscreen map"}
          title={props.full ? "Exit fullscreen map" : "Fullscreen map"}
          onClick={props.toggleFull}
        >
          {props.full ? <Minimize2 size={16} /> : <Expand size={16} />}
        </button>
        <button
          className="mapbtn"
          aria-label="Fit ranked opportunities"
          title="Fit ranked opportunities"
          disabled={!props.data.zones.length}
          onClick={fitResults}
        >
          <Scan size={16} />
        </button>
        <button
          className="mapbtn"
          aria-label="Map layers"
          title="Map layers"
          onClick={() => setMenu(!menu)}
        >
          <Layers3 size={17} />
        </button>
        {menu && (
          <div className="layer-menu">
            <strong>Map layers</strong>
            {(Object.keys(layerLabels) as (keyof Layers)[]).map((k) => (
              <label key={k}>
                <input
                  type="checkbox"
                  checked={props.layers[k]}
                  onChange={(e) =>
                    props.setLayers({ ...props.layers, [k]: e.target.checked })
                  }
                />
                {layerLabels[k]}
              </label>
            ))}
          </div>
        )}
        <button
          className="mapbtn"
          title="Draw analysis area"
          aria-label="Draw analysis area"
          onClick={() => {
            props.setPolygon([]);
            props.setDraw(true);
          }}
        >
          <Pencil size={16} />
        </button>
      </div>
      <div className="zoom-tools">
        <button aria-label="Zoom in" onClick={() => map.current?.zoomIn()}>
          <Plus />
        </button>
        <button aria-label="Zoom out" onClick={() => map.current?.zoomOut()}>
          <Minus />
        </button>
        <button aria-label="Reset map extent" onClick={reset}>
          <Maximize size={15} />
        </button>
        <button
          aria-label="Use my location"
          onClick={() =>
            navigator.geolocation?.getCurrentPosition(
              (p) =>
                props.onPoint(
                  [p.coords.longitude, p.coords.latitude],
                  "My location",
                ),
              () =>
                props.onError(
                  "Device location is unavailable or permission was denied.",
                ),
            )
          }
        >
          <LocateFixed size={16} />
        </button>
      </div>
      <div className="compass">
        <Navigation2 size={15} fill="currentColor" /> N
      </div>
      {(props.draw || props.polygon.length > 0) && (
        <div className="drawbar">
          {props.draw ? "Click the map to draw" : "Custom area"}{" "}
          {props.draw && (
            <>
              <button
                aria-label="Undo vertex"
                onClick={() => props.setPolygon(props.polygon.slice(0, -1))}
              >
                <Undo2 size={15} />
              </button>
              <button
                disabled={props.polygon.length < 3}
                onClick={() => props.setDraw(false)}
              >
                <Check size={15} /> Finish
              </button>
            </>
          )}
          <button
            aria-label="Clear drawn area"
            onClick={() => {
              props.setDraw(false);
              props.setPolygon([]);
            }}
          >
            <X size={15} />
          </button>
        </div>
      )}
      <div className="maplegend">
        <span>
          <Hexagon size={11} fill="#73bb96" color="#388362" /> Opportunity
        </span>
        <span>
          <i className="dot orange" /> Competitor
        </span>
        <span>
          <i className="dot partner-ring" /> Complementary
        </span>
        {props.selected && (
          <span>
            <i className="dot site-ring" />
            {props.radius} mi radius
          </span>
        )}
      </div>
      <div className="attribution">
        <a href="/licenses/NOTICE.txt" target="_blank" rel="noreferrer">
          © Overture Maps Foundation · © OpenStreetMap contributors
        </a>{" "}
        {city.supplementalCredit && "· " + city.supplementalCredit}
      </div>
    </div>
  );
}
