"use client";
import { useEffect, useRef, useState } from "react";
import type {
  Map as CityMap,
  MapMouseEvent,
  ExpressionSpecification,
} from "maplibre-gl";
import models from "@/config/building-models.json";
import display from "@/config/building-display.json";
import catalog from "@/config/cities.json";
import { categories } from "@/config/categories";
import { benchmark } from "@/lib/discovery/finance";
import { Dialog } from "./Dialog";
import type { XY } from "@/lib/model";

type Feature = {
  id: string;
  parent: string;
  label?: string;
  floors?: number;
  kind?: string;
  subtype?: string;
  sqm: number;
  x: number;
  y: number;
  base_m: number;
  span_m: number;
  top_m: number;
  method: string;
  occupants?: string;
  tags?: string;
  screened: number;
};
type Model = {
  revision: string;
  bounds: [number, number, number, number];
  release: string;
};
const regions: Record<string, Model> = models as unknown as Record<
  string,
  Model
>;
const layer = "city-structures-3d";
export function buildingHit(m: CityMap, e: MapMouseEvent) {
  return (
    !!m.getLayer(layer) &&
    m.getLayoutProperty(layer, "visibility") !== "none" &&
    m.queryRenderedFeatures(e.point, { layers: [layer] }).length > 0
  );
}
function structureRole(f: Feature, category: string) {
  const tags = (f.tags ?? "").split("|");
  if (tags.includes(category)) return "Mapped competitor";
  if (categories[category]?.partners.some((tag) => tags.includes(tag)))
    return "Complementary business";
  if (f.screened && ["coffee_shop", "bakery"].includes(category))
    return "Screened food-service structure";
  return "Mapped structure";
}
type Props = {
  map: CityMap | null;
  city: string;
  category: string;
  selectedId?: string;
  focus?: XY;
  cityCenter?: XY;
  overhead?: boolean;
  selectionVersion?: number | { point: XY } | null;
  opportunityFocus?: XY;
  onAnalyze: (p: XY, id: string) => void;
  onPick?: (id: string) => void;
  skipPick?: boolean;
};
export default function BuildingView(props: Props) {
  const { map, city, category, selectedId } = props,
    region = regions[city];
  const latest = useRef(props);
  const [three, setThree] = useState(!props.overhead),
    [illustrate, setIllustrate] = useState(true),
    [hit, setHit] = useState<Feature | null>(null),
    [picked, setPicked] = useState(""),
    [saved, setSaved] = useState<Feature[]>([]),
    [compare, setCompare] = useState<Feature[]>([]),
    [message, setMessage] = useState("");
  const key = "geojeo:structures:" + city;
  useEffect(() => {
    latest.current = props;
  }, [props]);
  useEffect(() => {
    try {
      setThree(
        !props.overhead &&
          localStorage.getItem("geojeo:building-mode") !== "2d",
      );
      const records = JSON.parse(localStorage.getItem(key) || "[]");
      setSaved(Array.isArray(records) ? records : []);
    } catch {}
  }, [key, props.overhead]);
  useEffect(() => {
    if (!map || region) return;
    const source = "basemap-buildings";
    map.addSource(source, {
      type: "vector",
      url: "https://tiles.openfreemap.org/planet",
    });
    map.addLayer(
      {
        id: source,
        type: "fill-extrusion",
        source,
        "source-layer": "building",
        minzoom: 13,
        filter: ["!=", ["get", "hide_3d"], true],
        paint: {
          "fill-extrusion-color": display.colors.other,
          "fill-extrusion-height": [
            "coalesce",
            ["get", "render_height"],
            display.illustrativeMeters,
          ],
          "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
          "fill-extrusion-opacity": 0.92,
        },
      },
      "area-points",
    );
    const failed = (event: object) => {
      if ("sourceId" in event && event.sourceId === source)
        setMessage(
          "Building tiles could not load. The street map remains available.",
        );
    };
    map.on("error", failed);
    return () => {
      map.off("error", failed);
      if (!map.getStyle()) return;
      if (map.getLayer(source)) map.removeLayer(source);
      if (map.getSource(source)) map.removeSource(source);
    };
  }, [map, region]);
  useEffect(() => {
    if (!map || !region) return;
    const m = map;
    m.addSource("city-structures", {
      type: "vector",
      tiles: [
        location.origin +
          "/city-models/" +
          city +
          "/" +
          region.revision +
          "/{x}/{y}.pbf",
      ],
      promoteId: "parent",
      minzoom: 14,
      maxzoom: 14,
      bounds: region.bounds,
      attribution: "Overture Maps Foundation · OpenStreetMap contributors",
    });
    const before = m.getLayer("rank-dot")
      ? "rank-dot"
      : m.getLayer("markers")
        ? "markers"
        : m.getLayer("area-points")
          ? "area-points"
          : undefined;
    m.addLayer(
      {
        id: layer,
        type: "fill-extrusion",
        source: "city-structures",
        "source-layer": "structures",
        minzoom: 13,
        paint: {
          "fill-extrusion-base": ["get", "base_m"],
          "fill-extrusion-height": [
            "interpolate",
            ["linear"],
            ["zoom"],
            14,
            ["get", "base_m"],
            14.8,
            ["get", "top_m"],
          ],
          "fill-extrusion-color": display.colors.other,
          "fill-extrusion-opacity": 0.92,
        },
      },
      before,
    );
    m.addLayer(
      {
        id: "screened-footprints",
        type: "line",
        source: "city-structures",
        "source-layer": "structures",
        minzoom: 14,
        filter: ["==", ["get", "screened"], 1],
        paint: {
          "line-color": "#154b39",
          "line-width": 2,
          "line-dasharray": [2, 1],
        },
      },
      before,
    );
    let hovered = "";
    const state = (id: string, active: boolean) =>
      m.setFeatureState(
        { source: "city-structures", sourceLayer: "structures", id },
        { hover: active },
      );
    const move = (e: MapMouseEvent) => {
      if (!m.getLayer(layer)) return;
      const f = m.queryRenderedFeatures(e.point, { layers: [layer] })[0];
      const next = f?.properties.parent ?? "";
      if (next === hovered) return;
      if (hovered) state(hovered, false);
      hovered = next;
      if (hovered) state(hovered, true);
    };
    const click = (e: MapMouseEvent) => {
      if (latest.current.skipPick || !m.getLayer(layer)) return;
      const priority = [
        "rank-number",
        "area-rank",
        "rank-dot",
        "markers",
        "area-points",
      ].filter((l) => m.getLayer(l));
      if (
        priority.length &&
        m.queryRenderedFeatures(e.point, { layers: priority }).length
      )
        return;
      const f = m.queryRenderedFeatures(e.point, { layers: [layer] })[0];
      if (f) {
        setHit(f.properties as Feature);
        setPicked(String(f.properties.parent));
        setMessage("");
        latest.current.onPick?.(String(f.properties.parent));
      }
    };
    const fallback = () => {
      setThree(false);
      setMessage("3D rendering was interrupted. The 2D map is available.");
    };
    m.on("click", click);
    m.on("mousemove", move);
    m.on("webglcontextlost", fallback);
    return () => {
      m.off("click", click);
      m.off("mousemove", move);
      m.off("webglcontextlost", fallback);
      if (!m.getStyle()) return;
      if (m.getLayer("screened-footprints"))
        m.removeLayer("screened-footprints");
      if (m.getLayer(layer)) m.removeLayer(layer);
      if (m.getSource("city-structures")) m.removeSource("city-structures");
    };
  }, [map, region, city]);
  useEffect(() => {
    if (!map) return;
    const extrusion = region ? layer : "basemap-buildings";
    if (!map.getLayer(extrusion)) return;
    map.setLayoutProperty(extrusion, "visibility", three ? "visible" : "none");
    if (region)
      map.setLayoutProperty(
        "screened-footprints",
        "visibility",
        three ? "visible" : "none",
      );
    map.easeTo({
      ...(three && latest.current.opportunityFocus
        ? { center: latest.current.opportunityFocus, zoom: 16 }
        : {}),
      pitch: three ? 57 : 0,
      bearing: three ? -25 : 0,
      duration: 600,
    });
  }, [map, three, region]);
  const focusX = props.opportunityFocus?.[0],
    focusY = props.opportunityFocus?.[1];
  useEffect(() => {
    if (!map) return;
    if (focusX === undefined || focusY === undefined) {
      if (
        typeof props.selectionVersion === "number" &&
        props.selectionVersion > 0
      )
        setThree(false);
      return;
    }
    // A shared cell can already be selected on mount. Preserve an explicit
    // overhead preference on reload and tilt on the next user selection.
    let tilt = true;
    try {
      if (props.selectionVersion === 0) {
        tilt = localStorage.getItem("geojeo:building-mode") !== "2d";
      } else {
        localStorage.setItem("geojeo:building-mode", "3d");
      }
    } catch {}
    setThree(tilt);
    setHit(null);
    setPicked("");
    map.easeTo({
      center: [focusX, focusY],
      zoom: 16,
      pitch: tilt ? 57 : 0,
      bearing: tilt ? -25 : 0,
      duration: 650,
    });
  }, [map, focusX, focusY, props.selectionVersion]);
  useEffect(() => {
    if (!map?.getLayer(layer)) return;
    const tags = (t: string): ExpressionSpecification => [
      "in",
      "|" + t + "|",
      ["coalesce", ["get", "tags"], ""],
    ];
    const related = categories[category]?.partners ?? [];
    const color: ExpressionSpecification = [
      "case",
      ["==", ["get", "parent"], hit?.parent ?? (selectedId || picked)],
      display.colors.selected,
      ["boolean", ["feature-state", "hover"], false],
      "#505e57",
      tags(category),
      display.colors.competitor,
      ...(related.length
        ? [["any", ...related.map(tags)], display.colors.complementary]
        : []),
      [
        "all",
        ["==", ["get", "screened"], 1],
        ["literal", ["coffee_shop", "bakery"].includes(category)],
      ],
      display.colors.compatible,
      display.colors.other,
    ] as ExpressionSpecification;
    map.setPaintProperty(layer, "fill-extrusion-color", color);
    map.setFilter(
      layer,
      illustrate ? null : ["!=", ["get", "method"], "illustrative"],
    );
  }, [map, category, hit, picked, selectedId, illustrate, region]);
  if (!map) return null;
  const toggle = (v: boolean) => {
    setThree(v);
    try {
      localStorage.setItem("geojeo:building-mode", v ? "3d" : "2d");
    } catch {}
  };
  const go = () => {
    const center =
      props.focus ??
      props.cityCenter ??
      (catalog.find((c) => c.id === city)?.center as XY);
    map.easeTo({ center, zoom: 16, pitch: three ? 57 : 0, duration: 700 });
  };
  const status = hit ? structureRole(hit, category) : "";
  const estimate =
    category === "coffee_shop" || category === "bakery"
      ? benchmark(category, "independent", "small", "lease")
      : null;
  function inspect(f: Feature) {
    setHit(f);
    setPicked(f.parent);
    props.onPick?.(f.parent);
    setMessage("");
    map?.easeTo({ center: [f.x, f.y], zoom: 16, duration: 450 });
  }
  function save() {
    if (!hit) return;
    const list = [hit, ...saved.filter((f) => f.parent !== hit.parent)].slice(
      0,
      25,
    );
    try {
      localStorage.setItem(key, JSON.stringify(list));
      setSaved(list);
      setMessage("Building saved on this device.");
    } catch {
      setMessage("Browser storage is unavailable.");
    }
  }
  return (
    <div className="building-control">
      <div className="building-buttons">
        <button aria-pressed={!three} onClick={() => toggle(false)}>
          2D
        </button>
        <button aria-pressed={three} onClick={() => toggle(true)}>
          3D
        </button>
        <button onClick={go} title="Zoom to building footprints">
          Street view
        </button>
      </div>
      {three && (
        <details>
          <summary>Building controls</summary>
          <label>
            Pitch{" "}
            <input
              aria-label="Camera pitch"
              type="range"
              min="0"
              max="75"
              defaultValue={57}
              onChange={(e) => map.setPitch(+e.target.value)}
            />
          </label>
          <button onClick={() => map.rotateTo(map.getBearing() + 30)}>
            Rotate 30°
          </button>
          <button
            onClick={() => {
              const el = map.getContainer().parentElement;
              if (document.fullscreenElement) void document.exitFullscreen();
              else void el?.requestFullscreen?.();
            }}
          >
            Fullscreen
          </button>
          {region ? (
            <>
              <label>
                <input
                  type="checkbox"
                  checked={illustrate}
                  onChange={(e) => setIllustrate(e.target.checked)}
                />{" "}
                Illustrative heights
              </label>
              <p>
                Orange · competitor　Blue · complementary　Dashed green outline
                · screened　Purple · selected　Gray · other
              </p>
              <button
                onClick={() => {
                  const f =
                    map
                      .queryRenderedFeatures(undefined, { layers: [layer] })
                      .find((f) => f.properties.screened) ||
                    map.queryRenderedFeatures(undefined, {
                      layers: [layer],
                    })[0];
                  if (f) inspect(f.properties as Feature);
                  else
                    setMessage(
                      "Choose Street view or zoom into a neighborhood to inspect buildings.",
                    );
                }}
              >
                Inspect visible building
              </button>
              {saved.map((f) => (
                <button key={f.parent} onClick={() => inspect(f)}>
                  Saved · {f.label || f.parent}
                </button>
              ))}
            </>
          ) : (
            <p>
              Mapped building shapes and estimated heights from OpenFreeMap.
            </p>
          )}
        </details>
      )}
      {message && !hit && <small role="status">{message}</small>}
      {hit && (
        <Dialog title="Building information" onClose={() => setHit(null)}>
          <h3>
            {hit.label ||
              "Building at " + hit.y.toFixed(5) + ", " + hit.x.toFixed(5)}
          </h3>
          <p>
            {status} · {hit.kind || hit.subtype || "Unclassified"} ·
            Availability unverified
          </p>
          <dl className="facts">
            {Object.entries({
              "Overture building": hit.parent,
              ...(hit.parent !== hit.id ? { "Building part": hit.id } : {}),
              "Rendered height": hit.span_m.toFixed(1) + " m · " + hit.method,
              "Base / top":
                hit.base_m.toFixed(1) + " / " + hit.top_m.toFixed(1) + " m",
              "Above-ground floors": hit.floors ?? "Unknown",
              "Parent footprint": hit.sqm.toLocaleString() + " m²",
              "Mapped occupants":
                (
                  JSON.parse(hit.occupants || "[]") as {
                    name?: string;
                    category?: string;
                    id: string;
                  }[]
                )
                  .map(
                    (o) =>
                      (o.name || o.id) +
                      (o.category
                        ? " · " + o.category.replaceAll("_", " ")
                        : ""),
                  )
                  .join(", ") || "No matching mapped establishment",
            }).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <p>
            {hit.screened
              ? "Footprint and mapped occupancy passed the food-service screening checks."
              : "Compatibility requires an on-site review."}{" "}
            Confirm vacancy, zoning, usable floor area and utilities with the
            owner.
          </p>
          <p>
            Startup investment ·{" "}
            {estimate ? (
              <>
                <a href={estimate.source}>{estimate.name}</a> · $
                {estimate.low.toLocaleString()}–$
                {estimate.high.toLocaleString()} · {estimate.scope}
              </>
            ) : (
              "No benchmark for this category"
            )}
            .
          </p>
          <div className="actions">
            <button
              className="outline"
              onClick={() => {
                props.onAnalyze([hit.x, hit.y], hit.parent);
                setHit(null);
              }}
            >
              Analyze location
            </button>
            <button className="outline" onClick={save}>
              Save building
            </button>
            <button
              className="outline"
              onClick={() =>
                setCompare(
                  [
                    hit,
                    ...compare.filter((f) => f.parent !== hit.parent),
                  ].slice(0, 4),
                )
              }
            >
              Compare building
            </button>
            <button
              className="outline"
              onClick={() => {
                const url = URL.createObjectURL(
                  new Blob(
                    [
                      JSON.stringify(
                        {
                          release: region?.release,
                          city,
                          category,
                          building: hit,
                          role: status,
                          availability: null,
                          startupBenchmark: estimate,
                          comparison: compare,
                        },
                        null,
                        2,
                      ),
                    ],
                    { type: "application/json" },
                  ),
                );
                const a = document.createElement("a");
                a.href = url;
                a.download = "GeoJeo-building-report.json";
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 500);
              }}
            >
              Export report
            </button>
          </div>
          {message && <p role="status">{message}</p>}
          {compare.length > 0 && (
            <>
              <h3>Building comparison</h3>
              {compare.map((f) => (
                <p key={f.parent}>
                  {f.label || f.parent} · {f.sqm.toLocaleString()} m² ·{" "}
                  {f.span_m.toFixed(1)} m ({f.method})
                </p>
              ))}
            </>
          )}
        </Dialog>
      )}
    </div>
  );
}
