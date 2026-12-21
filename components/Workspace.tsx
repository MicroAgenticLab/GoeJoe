"use client";
import Architecture from "./Architecture";
import WorkspaceHeader, { useWorkspaceTheme } from "./WorkspaceHeader";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type CSSProperties,
} from "react";
import {
  Map as MapIcon,
  Compass,
  GitCompareArrows,
  Bookmark,
  Database,
  ChevronDown,
  ChevronRight,
  MapPin,
  ArrowDownToLine,
  SlidersHorizontal,
  Coffee,
  ScanSearch,
  LocateFixed,
  Search,
  Layers3,
  ArrowUpRight,
  Check,
  Target,
  Radius,
  Hexagon,
  Info,
  X,
  FileSpreadsheet,
  Printer,
  Phone,
  ExternalLink,
  Navigation,
  Trash2,
  ArrowRight,
  Settings2,
  MapPinned,
} from "lucide-react";
import { categories } from "@/config/categories";
import {
  defaults,
  factors,
  radii,
  presets,
  pretty,
  safePhone,
  safeWebsite,
  type XY,
  type Result,
  type Payload,
  type Place,
  type DatasetMetadata,
  type AnalysisLocation,
  type Saved,
} from "@/lib/model";
import { type Layers } from "@/lib/browser";
import { distance, withinBounds } from "@/lib/spatial";
import { normalize } from "@/lib/scoring";
import { downloadReport, reportRows, limitation } from "@/lib/report";
import { readSaved, writeSaved } from "@/lib/saved";
import { Dialog } from "./Dialog";
import PrintReport from "./PrintReport";
import { usePanels } from "./usePanels";
import { workspaceLink, type Preferences } from "@/lib/workspace-link";
import {
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Maximize2,
  Share2,
} from "lucide-react";
import { Summary, Details } from "./Analysis";
const MapView = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => <div className="mapframe loading">Loading market map…</div>,
});
const Comparison = dynamic(() => import("./Comparison"));
type Modal =
  | "about"
  | "compare"
  | "saved"
  | "save"
  | "weights"
  | "detail"
  | "business"
  | "export"
  | null;
const startingLayers: Layers = {
  opportunity: true,
  competitors: true,
  partners: true,
  activity: false,
  other: false,
  buildings: false,
  boundaries: false,
};
const fmt = (n: number) => n.toLocaleString("en-US");
async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const body = await res.json();
  if (!res.ok) throw Error(body?.error ?? "Request failed. Please try again.");
  return body;
}
import OpportunityDecision from "./OpportunityDecision";
export default function Workspace({
  meta,
  initial,
  cityId,
  picker,
  onCity,
  options,
  prefs,
  initialPoint,
}: {
  cityId: string;
  picker: (p: Preferences) => ReactNode;
  onCity: (id: string, p: Preferences, point?: XY, release?: string) => void;
  options: string[];
  prefs: Preferences;
  initialPoint: XY | null;
  meta: DatasetMetadata;
  initial: Payload;
}) {
  const router = useRouter();
  const { dark, toggleTheme } = useWorkspaceTheme();
  const [category, setCategory] = useState(prefs.category),
    [radius, setRadius] = useState(prefs.radius),
    [weights, setWeights] = useState(prefs.weights),
    [data, setData] = useState(initial);
  const [point, setPoint] = useState<AnalysisLocation | null>(
      initialPoint
        ? { point: initialPoint, name: "" }
        : (initial.zones[0] ?? null),
    ),
    [focus, setFocus] = useState<AnalysisLocation | null>(
      initialPoint ? { point: initialPoint, name: "" } : null,
    ),
    [compare, setCompare] = useState<AnalysisLocation[]>([]),
    [saved, setSaved] = useState<Saved[]>([]);
  const [modal, setModal] = useState<Modal>(null),
    [name, setName] = useState(""),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [query, setQuery] = useState(""),
    [hits, setHits] = useState<(Place & { addressOnly?: boolean })[]>([]),
    [searching, setSearching] = useState(false),
    [business, setBusiness] = useState<Place | null>(null);
  const [layers, setLayers] = useState(startingLayers),
    [draw, setDraw] = useState(false),
    [polygon, setPolygon] = useState<XY[]>([]),
    [area, setArea] = useState<XY[]>([]),
    [mobileControls, setMobileControls] = useState(false),
    [cardList, setCardList] = useState(false);
  const [analysisError, setAnalysisError] = useState("");
  const [editId, setEditId] = useState<string | null>(null),
    [revision, refresh] = useState(0);
  const businessRequest = useRef(0);
  const { layout, set: setLayout, full, setFull, drag, resize } = usePanels();
  const [sort, setSort] = useState("score"),
    [hover, setHover] = useState<string | null>(null);
  const queryKey = JSON.stringify([category, radius, weights, area]);
  const [resultKey, setResultKey] = useState(queryKey);
  const valid = resultKey === queryKey && !analysisError;
  const exact = point
    ? data.selected.find((r) => distance(r.point, point.point) < 0.00001)
    : null;
  const selected =
    valid && point
      ? (exact ??
        data.zones.find((r) => distance(r.point, point.point) < 0.00001) ??
        null)
      : null;
  const comparison = valid
    ? compare.flatMap(
        (c) =>
          data.selected.find((r) => distance(c.point, r.point) < 0.00001) ?? [],
      )
    : [];
  const ranked = valid
    ? [...data.zones].sort((a, b) =>
        sort === "competition"
          ? a.metrics.competitors - b.metrics.competitors
          : sort === "partners"
            ? b.metrics.partners - a.metrics.partners
            : sort === "activity"
              ? b.metrics.total - a.metrics.total
              : 0,
      )
    : [];
  const endpoint = "/api/explore?city=" + cityId;
  const settings = { category, radius, weights };
  function paneToggle(side: "left" | "right") {
    if (window.matchMedia("(max-width:960px)").matches) {
      if (side === "left") {
        setMobileControls(!mobileControls);
        setCardList(false);
      } else {
        setCardList(!cardList);
        setMobileControls(false);
      }
    } else setLayout((v) => ({ ...v, [side]: !v[side] }));
  }
  function splitter(side: "left" | "right") {
    return (
      <div
        className={"splitter " + side}
        role="separator"
        aria-label={"Resize " + side + " panel"}
        aria-orientation="vertical"
        aria-valuenow={layout[side === "left" ? "leftWidth" : "rightWidth"]}
        tabIndex={0}
        onPointerDown={(e) => drag(e, side)}
        onKeyDown={(e) => {
          if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
            e.preventDefault();
            resize(
              side,
              layout[side === "left" ? "leftWidth" : "rightWidth"] +
                (e.key === "ArrowRight" ? 12 : -12) *
                  (side === "left" ? 1 : -1),
            );
          }
        }}
      />
    );
  }
  async function share() {
    const url =
      location.origin +
      workspaceLink(cityId, settings, meta.release, selected?.point);
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Workspace link copied.");
    } catch {
      window.prompt("Copy workspace link", url);
    }
  }
  useEffect(() => {
    try {
      setSaved(readSaved());
    } catch {
      setMessage("Saved locations could not be read in this browser.");
    }
  }, []);
  useEffect(() => {
    if (!draw) setArea(polygon);
  }, [polygon, draw]);
  useEffect(() => {
    const c = new AbortController();
    setBusy(true);
    setAnalysisError("");
    const t = setTimeout(() => {
      json<Payload>(endpoint, {
        method: "POST",
        signal: c.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          radius,
          weights,
          locations: [...(point ? [point] : []), ...compare],
          polygon: area,
        }),
      })
        .then((v) => {
          if (!c.signal.aborted) {
            setData(v);
            setResultKey(queryKey);
          }
        })
        .catch((e) => {
          if (!c.signal.aborted) setAnalysisError(e.message);
        })
        .finally(() => {
          if (!c.signal.aborted) setBusy(false);
        });
    }, 130);
    return () => {
      clearTimeout(t);
      c.abort();
    };
  }, [
    category,
    radius,
    weights,
    point,
    compare,
    area,
    revision,
    endpoint,
    queryKey,
  ]);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(""), 6500);
    return () => clearTimeout(t);
  }, [message]);
  useEffect(() => {
    if (query.trim().length < 2) {
      setHits([]);
      setSearching(false);
      return;
    }
    const c = new AbortController();
    setSearching(true);
    const t = setTimeout(
      () =>
        json<Place[]>(endpoint + "&search=" + encodeURIComponent(query), {
          signal: c.signal,
        })
          .then((v) => {
            setHits(v);
            setSearching(false);
          })
          .catch(() => {
            if (!c.signal.aborted) {
              setSearching(false);
              setMessage("Search unavailable. Try again.");
            }
          }),
      220,
    );
    return () => {
      c.abort();
      clearTimeout(t);
    };
  }, [query, endpoint]);
  async function openDetectedCity(coords: XY) {
    try {
      const response = await fetch("/api/cities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(coords),
      });
      if (!response.ok) throw Error();
      const match = await response.json();
      if (!match?.city) {
        setMessage("No nearby U.S. city found. Use Choose city to search.");
        return;
      }
      if (
        !match.exact &&
        !window.confirm(
          "Open nearby " + match.city.name + ", " + match.city.state + "?",
        )
      )
        return;
      router.push(
        "/?coverage=county&city=" + encodeURIComponent(match.city.id),
      );
    } catch {
      setMessage("City detection is unavailable. Search by city or state.");
    }
  }
  const [decisionId, setDecisionId] = useState<string | null>(null);
  const decision = data.zones.find(
    (z) => z.id === decisionId && z.point.join() === point?.point.join(),
  );
  function select(coords: XY, label = "", fly = true) {
    if (!withinBounds(coords, meta.bounds)) {
      if (label === "My location") {
        void openDetectedCity(coords);
        return;
      }
      setMessage("Choose a point inside the " + meta.city + " study area.");
      setLayers((v) => ({ ...v, boundaries: true }));
      return;
    }
    const loc = { point: coords, name: label };
    setPoint(loc);
    const zone = data.zones.find((z) => distance(z.point, coords) < 0.00001);
    setDecisionId(zone?.id ?? null);
    if (zone) {
      setLayout((l) => (l.right ? l : { ...l, right: true }));
      if (window.matchMedia("(max-width:960px)").matches) {
        setCardList(true);
        setMobileControls(false);
      }
    }
    if (zone)
      document
        .getElementById("rank-" + zone.id)
        ?.scrollIntoView({ block: "nearest" });
    if (fly) setFocus(loc);
    setQuery("");
  }
  async function inspect(id: string) {
    const ticket = ++businessRequest.current;
    try {
      const p = await json<Place>(endpoint + "&id=" + encodeURIComponent(id));
      if (ticket === businessRequest.current) {
        setBusiness(p);
        setModal("business");
        setQuery("");
      }
    } catch {
      setMessage("Business details could not load.");
    }
  }
  function addCompare(loc: AnalysisLocation) {
    if (compare.some((l) => distance(l.point, loc.point) < 0.01)) {
      setModal("compare");
      return;
    }
    if (compare.length === 3) {
      setModal("compare");
      setMessage("Remove a location before adding a fourth.");
      return;
    }
    setCompare([...compare, loc]);
    setMessage(loc.name + " added to comparison.");
  }
  function store(items: Saved[]) {
    try {
      writeSaved(items);
      setSaved(items);
      return true;
    } catch {
      setMessage("Browser storage is unavailable.");
      return false;
    }
  }
  function saveForm(r: Result) {
    setName(r.name);
    setNote("");
    setEditId(null);
    setModal("save");
  }
  function openSaved(item: Saved) {
    if ((item.city ?? "austin") !== cityId || item.release !== meta.release) {
      onCity(item.city ?? "austin", item, item.point, item.release);
      return;
    }
    setCategory(item.category);
    setRadius(item.radius);
    setWeights(item.weights);
    select(item.point, item.name);
    setModal(null);
    if (item.release !== meta.release)
      setMessage("Recalculated with the current dataset release.");
  }
  function detail() {
    if (!selected) return;
    if (!point) setPoint({ point: selected.point, name: selected.name });
    setModal("detail");
  }
  const reportResults = [
    ...(selected ? [selected] : []),
    ...comparison.filter(
      (r) => !selected || distance(r.point, selected.point) > 0.001,
    ),
  ];
  const rows =
    modal === "export"
      ? reportRows(
          reportResults,
          categories[category].label,
          radius,
          weights,
          meta,
        )
      : [];
  return (
    <>
      <div
        className={"app-shell station " + (full ? "fullmap" : "")}
        style={
          {
            "--left": (layout.left ? layout.leftWidth : 44) + "px",
            "--right": (layout.right ? layout.rightWidth : 44) + "px",
          } as CSSProperties
        }
      >
        <WorkspaceHeader
          scenario={{ city: cityId, prefs: settings, point: selected?.point }}
          city={meta.city}
          dark={dark}
          toggleTheme={toggleTheme}
          compareCount={compare.length}
          active={
            modal === "saved" || modal === "compare" || modal === "about"
              ? modal
              : "explore"
          }
          onNavigate={(key) =>
            key === "discover"
              ? router.push("/discover?coverage=study&city=" + cityId)
              : setModal(key === "explore" ? null : key)
          }
        />
        <main>
          <div className="station-toolbar">
            <div className="toolbar-title">
              <Compass size={19} />
              <h1>Location explorer</h1>
              {picker(settings)}{" "}
              <a className="outline" href={"/?city=" + cityId}>
                View whole city
              </a>
            </div>
            <div className="actions">
              <button
                className="outline"
                aria-label="Save location"
                disabled={!selected || busy}
                onClick={() => selected && saveForm(selected)}
              >
                <Bookmark size={15} />
                <span>Save</span>
              </button>
              <button
                className="outline"
                aria-label="Compare location"
                disabled={!selected || busy}
                onClick={() => selected && addCompare(selected)}
              >
                <GitCompareArrows size={16} />
                <span>Compare</span>
              </button>
              <button
                className="outline"
                aria-label="Share workspace"
                onClick={share}
              >
                <Share2 size={15} />
                <span>Share</span>
              </button>
              <button
                className="outline"
                aria-label="Export report"
                disabled={!selected || busy}
                onClick={() => setModal("export")}
              >
                <ArrowDownToLine size={16} />
                <span>Export report</span>
              </button>
            </div>
          </div>
          <section className={"overview " + (!layout.overview ? "folded" : "")}>
            <div className="overview-top">
              <div>
                <button
                  aria-label="Toggle location overview"
                  aria-expanded={layout.overview}
                  onClick={() =>
                    setLayout((l) => ({ ...l, overview: !l.overview }))
                  }
                >
                  <ChevronDown size={15} />
                </button>
                <span>Location overview</span>
                <h2>
                  {selected?.name ??
                    (point ? "Analyzing location…" : "Select a location")}
                </h2>
                <small>
                  {categories[category].label} · {radius} mi
                </small>
              </div>
              <button
                className="outline"
                disabled={!selected || busy}
                onClick={detail}
              >
                View analysis <ArrowUpRight size={13} />
              </button>
            </div>
            {layout.overview &&
              (selected ? (
                <Summary r={selected} />
              ) : (
                <p className="overview-empty">
                  {point
                    ? "Calculating the geographic indicators…"
                    : "Choose a ranked opportunity or click the map to inspect its indicators."}
                </p>
              ))}
          </section>
          {analysisError && (
            <div role="alert" className="notice">
              {analysisError}
              <button onClick={() => refresh((v) => v + 1)}>Retry</button>
            </div>
          )}
          <div className="workspace">
            <aside
              className={
                "controls " +
                (!layout.left ? "rail " : "") +
                (mobileControls ? "expanded" : "")
              }
            >
              {splitter("left")}
              <div className="panel-title">
                <SlidersHorizontal size={17} />
                <h2>Analysis controls</h2>
                <button
                  className="mobile-fold"
                  aria-label="Toggle controls"
                  onClick={() => paneToggle("left")}
                >
                  {layout.left ? (
                    <PanelLeftClose size={17} />
                  ) : (
                    <PanelLeftOpen size={17} />
                  )}
                </button>
              </div>
              <div className="controls-body">
                <label className="fieldlabel" htmlFor="business">
                  Business type
                </label>
                <div className="selectbox">
                  <Coffee size={16} />
                  <select
                    id="business"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    {Object.entries(categories)
                      .filter(([k]) => options.includes(k))
                      .map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      ))}
                  </select>
                  <ChevronDown size={14} />
                </div>
                <div className="fieldlabel">
                  <Radius size={14} /> Analysis radius
                </div>
                <div className="radius-group">
                  {radii.map((r) => (
                    <button
                      key={r}
                      aria-pressed={r === radius}
                      className={r === radius ? "chosen" : ""}
                      onClick={() => setRadius(r)}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                <span className="helper">Miles · straight-line distance</span>
                <div className="controls-rule" />
                <button
                  className="weight-button"
                  onClick={() => setModal("weights")}
                >
                  <Settings2 size={16} /> Scoring weights{" "}
                  <ChevronRight size={14} />
                </button>
                <button
                  className="primary find"
                  onClick={() => {
                    setPoint(null);
                    setFocus(null);
                    refresh((v) => v + 1);
                    setCardList(true);
                    setMobileControls(false);
                  }}
                >
                  <ScanSearch size={17} /> Find opportunities
                </button>
                <div className="source-box">
                  <div className="source-title">
                    <Database size={15} /> Data source
                  </div>
                  <strong>Overture Maps</strong>
                  <span>
                    <i className="dot green" /> Release {meta.release}
                  </span>
                </div>
              </div>
            </aside>
            <section className="map-panel">
              <div className="mapwrap">
                <div className="searchwrap">
                  <Search size={16} />
                  <input
                    aria-label="Search businesses or addresses"
                    placeholder="Search places or addresses"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") setQuery("");
                    }}
                  />
                  {query && (
                    <button
                      aria-label="Clear search"
                      onClick={() => setQuery("")}
                    >
                      <X size={13} />
                    </button>
                  )}
                  {query.trim().length >= 2 && (
                    <div className="searchresults">
                      {searching ? (
                        <p>Searching…</p>
                      ) : hits.length ? (
                        hits.map((p) => (
                          <button
                            key={p.id}
                            onClick={() => {
                              select([p.x, p.y], p.name);
                              if (p.addressOnly) {
                                setModal("detail");
                              } else {
                                setBusiness(p);
                                setModal("business");
                              }
                            }}
                          >
                            <MapPin size={14} />
                            <span>
                              {p.name ?? "Unnamed place"}
                              <small>
                                {p.address?.freeform ?? pretty(p.category)}
                              </small>
                            </span>
                          </button>
                        ))
                      ) : (
                        <p>No matching places or addresses.</p>
                      )}
                    </div>
                  )}
                </div>
                <MapView
                  cityId={cityId}
                  hovered={hover}
                  full={full}
                  toggleFull={() => setFull(!full)}
                  onVisibleArea={(v) => {
                    setDraw(false);
                    setPolygon(v);
                    setPoint(null);
                  }}
                  meta={meta}
                  data={
                    valid
                      ? data
                      : {
                          zones: [],
                          selected: [],
                          cells: [],
                          eligible: 0,
                          nearby: [],
                        }
                  }
                  category={category}
                  radius={radius}
                  selected={point}
                  focus={focus}
                  onPoint={select}
                  onBusiness={inspect}
                  layers={layers}
                  setLayers={setLayers}
                  polygon={polygon}
                  setPolygon={setPolygon}
                  draw={draw}
                  setDraw={setDraw}
                  onError={setMessage}
                  dark={dark}
                />
              </div>
            </section>
            <aside
              className={
                "results " +
                (!layout.right ? "rail " : "") +
                (cardList ? "open" : "")
              }
            >
              {splitter("right")}
              <div className="panel-title">
                <Target size={17} />
                <h2>Ranked opportunities</h2>
                <span className="count">{data.zones.length}</span>
                <button
                  className="mobile-fold"
                  aria-label="Toggle results"
                  onClick={() => paneToggle("right")}
                >
                  {layout.right ? (
                    <PanelRightClose size={16} />
                  ) : (
                    <PanelRightOpen size={16} />
                  )}
                </button>
              </div>
              <div className="result-body">
                {decision && (
                  <OpportunityDecision
                    key={decision.id + category}
                    city={cityId}
                    category={category}
                    rank={data.zones.indexOf(decision) + 1}
                    point={decision.point}
                    name={decision.name}
                    release={meta.release}
                    buildingId={decision.buildingId}
                    result={decision}
                    weights={weights}
                    onSave={() => saveForm(decision)}
                    onCompare={() => addCompare(decision)}
                    onClose={() => setDecisionId(null)}
                  />
                )}

                <div className="rank-caption">
                  <label>
                    Sort{" "}
                    <select
                      aria-label="Sort opportunities"
                      value={sort}
                      onChange={(e) => setSort(e.target.value)}
                    >
                      <option value="score">Opportunity score</option>
                      <option value="competition">Lowest competition</option>
                      <option value="partners">Complementary places</option>
                      <option value="activity">Commercial activity</option>
                    </select>
                  </label>
                  <span>
                    SCORE <Info size={11} />
                  </span>
                </div>
                <div aria-busy={busy} className="rankings">
                  {ranked.map((r) => {
                    const i = data.zones.indexOf(r);
                    const on =
                      selected && distance(selected.point, r.point) < 0.01;
                    return (
                      <button
                        key={r.id}
                        id={"rank-" + r.id}
                        onMouseEnter={() => setHover(r.id)}
                        onMouseLeave={() => setHover(null)}
                        onFocus={() => setHover(r.id)}
                        onBlur={() => setHover(null)}
                        aria-pressed={!!on}
                        disabled={!!analysisError}
                        className={
                          "rank " +
                          (i === 0 ? "leading " : "") +
                          (on ? "picked" : "")
                        }
                        onClick={() => select(r.point, r.name)}
                      >
                        <span className="rank-index">{i + 1}</span>
                        <span className="rank-content">
                          <strong>{r.name}</strong>
                          <small>
                            {r.metrics.competitors} competitors ·{" "}
                            {r.metrics.partners} complementary businesses
                          </small>
                          <small>
                            {
                              factors[
                                r.components.indexOf(
                                  Math.max(...r.components.map((v) => v ?? -1)),
                                )
                              ]
                            }{" "}
                            leads this score.
                          </small>
                        </span>
                        <b>{r.score}</b>
                      </button>
                    );
                  })}
                  {!data.zones.length && (
                    <p className="muted">
                      No eligible cells in this area. Expand or clear the drawn
                      boundary.
                    </p>
                  )}
                </div>
                <div className="rank-foot">
                  <Hexagon size={14} />
                  {busy
                    ? "Updating analysis…"
                    : fmt(data.eligible) + " eligible cells analyzed"}
                </div>
              </div>
            </aside>
          </div>
        </main>
      </div>
      {message && (
        <div role="status" className="toast">
          <Info size={16} />
          {message}
          <button
            aria-label="Dismiss notification"
            onClick={() => setMessage("")}
          >
            <X size={14} />
          </button>
        </div>
      )}
      {modal === "weights" && (
        <Dialog title="Scoring weights" onClose={() => setModal(null)}>
          <p className="muted">
            Adjust the emphasis of each indicator. Percentages update
            automatically across the five factors.
          </p>
          <label className="fieldlabel">
            Preset
            <select
              className="textbox"
              value={
                Object.keys(presets).find(
                  (k) => presets[k].join() === weights.join(),
                ) ?? "Custom"
              }
              onChange={(e) => setWeights(presets[e.target.value])}
            >
              <option disabled>Custom</option>
              {Object.keys(presets).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          {factors.map((f, i) => (
            <label className="slider" key={f}>
              <span>
                {f}
                <b>
                  {Math.round(normalize(weights, [1, 1, 1, 1, 1])[i] * 100)}%
                </b>
              </span>
              <input
                type="range"
                min="0"
                max="100"
                value={weights[i]}
                onChange={(e) =>
                  setWeights(
                    weights.map((v, j) => (i === j ? +e.target.value : v)),
                  )
                }
              />
            </label>
          ))}
          <div className="dialog-actions">
            <button className="outline" onClick={() => setWeights(defaults)}>
              Reset to defaults
            </button>
            <button className="primary" onClick={() => setModal(null)}>
              <Check size={16} /> Done
            </button>
          </div>
        </Dialog>
      )}
      {modal === "about" && (
        <Dialog title="About the data" onClose={() => setModal(null)}>
          <div className="about-icon">
            <Layers3 />
          </div>
          <h2>Overture Maps · {meta.city}</h2>
          <p>
            GeoJeo evaluates mapped geographic indicators across {meta.city}. An{" "}
            {meta.bufferKm} km buffer includes nearby businesses beyond the
            study boundary.
          </p>
          <dl className="facts">
            {Object.entries({
              Release: meta.release,
              "Extraction date (UTC)": meta.extracted,
              "Mapped places in buffered extract": fmt(meta.counts.places),
              "Searchable address points": fmt(meta.counts.addresses),
              "Building footprints": fmt(meta.counts.buildings),
              "Road segments": fmt(meta.counts.roadSegments),
              "Taxonomy categories": fmt(meta.counts.categories),
            }).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <Architecture />
          <h3>Scoring methodology</h3>
          <p>
            Eligible H3 resolution 8 centers need at least 12 mapped commercial
            establishments and one mapped building. Water and mapped exclusion
            areas are removed. Scores rank five indicators against other
            eligible centers. Spatial separation keeps recommendations distinct.
          </p>
          <p>
            Complementary categories are editable business assumptions.
            Infrastructure totals use resolution 10 cell centers. Scores are
            relative heuristics. {limitation}
          </p>
          <h3>Attribution</h3>
          <p>
            © Overture Maps Foundation and source contributors. Geographic
            layers include © OpenStreetMap contributors (ODbL).{" "}
            {cityId === "austin" &&
              "Neighborhood planning areas come from the City of Austin."}{" "}
            Source datasets are listed on individual places.
          </p>
          <a
            href="https://docs.overturemaps.org/attribution/"
            target="_blank"
            rel="noreferrer"
          >
            Overture attribution and licenses ↗
          </a>{" "}
          ·{" "}
          <a href="/licenses/NOTICE.txt" target="_blank" rel="noreferrer">
            Regional source notices ↗
          </a>
        </Dialog>
      )}
      {modal === "detail" && selected && (
        <Dialog wide title="Location analysis" onClose={() => setModal(null)}>
          {busy ? (
            <p>Calculating location metrics…</p>
          ) : (
            <Details
              r={selected}
              weights={weights}
              nearby={data.nearby}
              onBusiness={inspect}
            />
          )}
        </Dialog>
      )}
      {modal === "compare" && (
        <Dialog wide title="Compare locations" onClose={() => setModal(null)}>
          <p className="muted">
            {categories[category].label} · {radius} mi · Release {meta.release}.
            All locations use the current scoring weights.
          </p>
          {busy ? (
            <p>Updating comparison…</p>
          ) : (
            <Comparison
              rows={comparison}
              weights={weights}
              onRemove={(i) => setCompare(compare.filter((_, j) => i !== j))}
              onSwap={(a, b) => {
                const next = [...compare];
                [next[a], next[b]] = [next[b], next[a]];
                setCompare(next);
              }}
            />
          )}
          <h3>Add a candidate</h3>
          <div className="choice-list">
            {data.zones
              .filter(
                (z) => !compare.some((l) => distance(l.point, z.point) < 0.01),
              )
              .map((z) => (
                <button
                  disabled={compare.length >= 3}
                  key={z.id}
                  onClick={() => addCompare(z)}
                >
                  <MapPin size={14} />
                  {z.name} <b>{z.score}</b>
                </button>
              ))}
          </div>
        </Dialog>
      )}
      {modal === "saved" && (
        <Dialog title="Saved locations" onClose={() => setModal(null)}>
          {saved.length === 0 ? (
            <div className="empty">
              <Bookmark />
              <h3>No saved locations yet</h3>
              <p>
                Select a candidate and choose Save in its location overview.
              </p>
            </div>
          ) : (
            saved.map((s) => (
              <div className="saved-row" key={s.id}>
                <strong>{s.name}</strong>
                <small>
                  {categories[s.category].label} · {s.radius} mi
                </small>
                {s.note && <p>{s.note}</p>}
                <div className="actions">
                  <button className="outline" onClick={() => openSaved(s)}>
                    Open
                  </button>
                  <button
                    className="outline"
                    onClick={() => {
                      setEditId(s.id);
                      setName(s.name);
                      setNote(s.note);
                      setModal("save");
                    }}
                  >
                    Edit
                  </button>
                  <button
                    className="outline"
                    onClick={() => {
                      if ((s.city ?? "austin") !== cityId) {
                        setMessage(
                          "Open this saved location to compare sites in its city.",
                        );
                        return;
                      }
                      addCompare(s);
                      setModal("compare");
                    }}
                  >
                    Compare
                  </button>
                  <button
                    className="iconbtn"
                    aria-label={"Remove " + s.name}
                    onClick={() => store(saved.filter((i) => i.id !== s.id))}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))
          )}
        </Dialog>
      )}
      {modal === "save" && (
        <Dialog
          title={editId ? "Edit saved location" : "Save location"}
          onClose={() => setModal(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const previous = saved.find((i) => i.id === editId);
              if (!previous && !selected) return;
              const item = {
                ...(previous ?? {
                  point: selected!.point,
                  city: cityId,
                  category,
                  radius,
                  weights,
                  release: meta.release,
                  id: crypto.randomUUID(),
                }),
                name: name.trim(),
                note: note.trim(),
              };
              if (!item.name) return;
              if (
                store(
                  previous
                    ? saved.map((s) => (s.id === editId ? item : s))
                    : [...saved, item],
                )
              ) {
                setModal("saved");
                setMessage("Location saved in this browser.");
              }
            }}
          >
            <label className="fieldlabel">
              Location name
              <input
                className="textbox"
                maxLength={180}
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label className="fieldlabel">
              Notes
              <textarea
                className="textbox"
                maxLength={500}
                rows={4}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            <button className="primary">
              <Bookmark size={16} /> Save location
            </button>
          </form>
        </Dialog>
      )}
      {modal === "business" && business && (
        <Dialog title="Business details" onClose={() => setModal(null)}>
          <div className="about-icon">
            <MapPinned />
          </div>
          <h2>{business.name ?? "Unnamed place"}</h2>
          <p>{pretty(business.category)}</p>
          <dl className="facts">
            {Object.entries({
              Address:
                [
                  business.address?.freeform,
                  business.address?.locality,
                  business.address?.postcode,
                ]
                  .filter(Boolean)
                  .join(", ") || "Unavailable",
              Confidence:
                business.confidence === undefined
                  ? "Unavailable"
                  : Math.round(business.confidence * 100) + "%",
              "Operating status": pretty(business.status ?? "unknown"),
              Sources: business.sources.join(", ") || "Unavailable",
              "Distance from selected location": selected
                ? (
                    distance(selected.point, [business.x, business.y]) /
                    1.609344
                  ).toFixed(2) + " mi straight-line"
                : "No location selected",
            }).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <div className="actions wrap">
            {safeWebsite(business.website) && (
              <a
                className="outline"
                href={safeWebsite(business.website)}
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink size={14} /> Website
              </a>
            )}
            {safePhone(business.phone) && (
              <a className="outline" href={safePhone(business.phone)}>
                <Phone size={14} />
                {business.phone}
              </a>
            )}
            <a
              className="outline"
              href={
                "https://www.google.com/maps/dir/?api=1&destination=" +
                business.y +
                "," +
                business.x
              }
              target="_blank"
              rel="noreferrer"
            >
              <Navigation size={14} /> Directions
            </a>
          </div>
          <button
            className="primary space-top"
            disabled={!withinBounds([business.x, business.y], meta.bounds)}
            onClick={() => {
              select([business.x, business.y], business.name);
              setModal("detail");
            }}
          >
            <LocateFixed size={16} /> Analyze this location
          </button>
        </Dialog>
      )}
      {modal === "export" && (
        <Dialog title="Export analysis report" onClose={() => setModal(null)}>
          <p>
            {reportResults.map((r) => r.name).join(" · ")}
            <br />
            {categories[category].label} · {radius} mi
          </p>
          <button
            className="export-option"
            onClick={() => {
              downloadReport(rows);
              setMessage("CSV report downloaded.");
            }}
          >
            <FileSpreadsheet />
            <span>
              <b>Download CSV</b>
              <small>Scores, metrics, methodology and source data</small>
            </span>
            <ArrowRight size={16} />
          </button>
          <button className="export-option" onClick={() => window.print()}>
            <Printer />
            <span>
              <b>Print or save PDF</b>
              <small>Formatted location and comparison report</small>
            </span>
            <ArrowRight size={16} />
          </button>
        </Dialog>
      )}
      {modal === "export" && (
        <PrintReport
          results={reportResults}
          category={categories[category].label}
          radius={radius}
          weights={weights}
          meta={meta}
          date={String(
            rows.find((row) => row[0] === "Analysis date")?.[1] ?? "",
          )}
        />
      )}
    </>
  );
}
