"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import {
  Map as MapIcon,
  Compass,
  GitCompareArrows,
  Bookmark,
  Database,
  Sun,
  Moon,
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
export default function Workspace({
  meta,
  initial,
}: {
  meta: DatasetMetadata;
  initial: Payload;
}) {
  const [category, setCategory] = useState("coffee_shop"),
    [radius, setRadius] = useState(1),
    [weights, setWeights] = useState(defaults),
    [data, setData] = useState(initial);
  const [point, setPoint] = useState<AnalysisLocation | null>(null),
    [focus, setFocus] = useState<AnalysisLocation | null>(null),
    [compare, setCompare] = useState<AnalysisLocation[]>([]),
    [saved, setSaved] = useState<Saved[]>([]);
  const [modal, setModal] = useState<Modal>(null),
    [name, setName] = useState(""),
    [note, setNote] = useState(""),
    [dark, setDark] = useState(false),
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
    [cardList, setCardList] = useState(true);
  const [analysisError, setAnalysisError] = useState("");
  const [editId, setEditId] = useState<string | null>(null),
    [revision, refresh] = useState(0);
  const businessRequest = useRef(0);
  const selected = (point ? data.selected[0] : data.zones[0]) ?? null;
  const comparison = data.selected.slice(point ? 1 : 0);
  const initialSkip = useRef(true);
  useEffect(() => {
    try {
      setSaved(readSaved());
      setDark(localStorage.getItem("geointel:theme") === "dark");
    } catch {
      setMessage("Saved locations could not be read in this browser.");
    }
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  useEffect(() => {
    if (!draw) setArea(polygon);
  }, [polygon, draw]);
  useEffect(() => {
    if (initialSkip.current) {
      initialSkip.current = false;
      return;
    }
    const c = new AbortController();
    setBusy(true);
    setAnalysisError("");
    const t = setTimeout(() => {
      json<Payload>("/api/explore", {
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
          if (!c.signal.aborted) setData(v);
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
  }, [category, radius, weights, point, compare, area, revision]);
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
        json<Place[]>("/api/explore?search=" + encodeURIComponent(query), {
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
  }, [query]);
  function select(coords: XY, label = "", fly = true) {
    if (!withinBounds(coords, meta.bounds)) {
      setMessage("Choose a point inside the Central Austin study area.");
      setLayers((v) => ({ ...v, boundaries: true }));
      return;
    }
    const loc = { point: coords, name: label };
    setPoint(loc);
    if (fly) setFocus(loc);
    setQuery("");
  }
  async function inspect(id: string) {
    const ticket = ++businessRequest.current;
    try {
      const p = await json<Place>("/api/explore?id=" + encodeURIComponent(id));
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
    setCategory(item.category);
    setRadius(item.radius);
    setWeights(item.weights);
    select(item.point, item.name);
    setModal(null);
    if (item.release !== meta.release)
      setMessage("Recalculated with the current dataset release.");
  }
  function changeTheme() {
    setDark(!dark);
    try {
      localStorage.setItem("geointel:theme", dark ? "light" : "dark");
    } catch {}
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
  const nav = [
    { label: "Explore", key: null, icon: Compass },
    { label: "Compare", key: "compare" as const, icon: GitCompareArrows },
    { label: "Saved locations", key: "saved" as const, icon: Bookmark },
    { label: "About the data", key: "about" as const, icon: Database },
  ];
  return (
    <>
      <div className="app-shell">
        <header>
          <div className="brand">
            <span className="brand-icon">
              <Layers3 size={23} strokeWidth={2.2} />
            </span>
            Geo<span>Intel</span>
          </div>
          <nav>
            {nav.map(({ label, key, icon: Icon }) => (
              <button
                key={label}
                className={
                  key === modal ||
                  (!["compare", "saved", "about"].includes(modal ?? "") &&
                    key === null)
                    ? "active"
                    : ""
                }
                onClick={() => setModal(key)}
              >
                <Icon size={16} />
                <span>{label}</span>
                {key === "compare" && compare.length > 0 && (
                  <b>{compare.length}</b>
                )}
              </button>
            ))}
          </nav>
          <div className="head-right">
            <span className="system">
              <i />
              Austin workspace
            </span>
            <button
              className="theme"
              aria-label="Toggle theme"
              onClick={changeTheme}
            >
              {dark ? <Sun size={17} /> : <Moon size={17} />}
            </button>
          </div>
        </header>
        <main>
          <div className="page-head">
            <div>
              <div className="breadcrumb">
                <Compass size={13} /> Workspace <ChevronRight size={12} />{" "}
                <b>Explore</b>
              </div>
              <h1>Location explorer</h1>
              <p>Find the right place for your next business.</p>
            </div>
            <div className="actions">
              <button
                className="outline export"
                disabled={!selected || busy || !!analysisError}
                onClick={() => setModal("export")}
              >
                <ArrowDownToLine size={16} /> Export report
              </button>
            </div>
          </div>
          <div className="workspace">
            <aside className={"controls " + (mobileControls ? "expanded" : "")}>
              <div className="panel-title">
                <SlidersHorizontal size={17} />
                <h2>Analysis controls</h2>
                <button
                  className="mobile-fold"
                  aria-label="Toggle controls"
                  onClick={() => setMobileControls(!mobileControls)}
                >
                  <ChevronDown size={17} />
                </button>
              </div>
              <div className="controls-body">
                <label className="fieldlabel" htmlFor="region">
                  Study area
                </label>
                <div className="selectbox">
                  <MapPin size={16} />
                  <select id="region" defaultValue="Austin">
                    <option>Austin</option>
                  </select>
                  <ChevronDown size={14} />
                </div>
                <span className="helper">Central Austin, Texas</span>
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
                    {Object.entries(categories).map(([k, v]) => (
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
                <button
                  className="outline analyze"
                  disabled={!selected || busy || !!analysisError}
                  onClick={detail}
                >
                  <LocateFixed size={16} /> Analyze this location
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
              <div className="map-heading">
                <div>
                  <MapIcon size={17} />
                  <h2>Market map</h2>
                </div>
                <span>
                  <i className="dot green" /> Austin, TX
                </span>
              </div>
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
                  meta={meta}
                  data={data}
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
            <aside className={"results " + (cardList ? "open" : "")}>
              <div className="panel-title">
                <Target size={17} />
                <h2>Ranked opportunities</h2>
                <span className="count">{data.zones.length}</span>
                <button
                  className="mobile-fold"
                  aria-label="Toggle results"
                  onClick={() => setCardList(!cardList)}
                >
                  <ChevronDown size={16} />
                </button>
              </div>
              <div className="result-body">
                <div className="rank-caption">
                  <span>LOCATION</span>
                  <span>
                    SCORE <Info size={11} />
                  </span>
                </div>
                <div aria-busy={busy} className="rankings">
                  {data.zones.map((r, i) => {
                    const on =
                      selected && distance(selected.point, r.point) < 0.01;
                    return (
                      <button
                        key={r.id}
                        disabled={!!analysisError}
                        className={"rank " + (on ? "picked" : "")}
                        onClick={() => select(r.point, r.name)}
                      >
                        <span className="rank-index">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <span className="rank-content">
                          <strong>{r.name}</strong>
                          <small>{r.metrics.competitors} competitors</small>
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
          {analysisError && (
            <div className="notice" role="alert">
              {analysisError}{" "}
              <button onClick={() => refresh((v) => v + 1)}>
                Retry analysis
              </button>
            </div>
          )}
          {selected && !analysisError && (
            <Summary
              busy={busy}
              r={selected}
              radius={radius}
              onDetail={detail}
              onSave={() => saveForm(selected)}
              onCompare={() => addCompare(selected)}
            />
          )}
          <footer>
            <span>
              <Layers3 size={14} /> GeoIntel <i /> Powered by Overture Maps
            </span>
            <button onClick={() => setModal("about")}>
              Data & methodology <ArrowUpRight size={13} />
            </button>
          </footer>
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
          <h2>Overture Maps · Austin</h2>
          <p>
            GeoIntel evaluates mapped geographic indicators across Central
            Austin. An {meta.bufferKm} km buffer includes nearby businesses
            beyond the study boundary.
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
            layers include © OpenStreetMap contributors (ODbL). Neighborhood
            names and planning boundaries come from the City of Austin. Source
            datasets are listed on individual places.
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
