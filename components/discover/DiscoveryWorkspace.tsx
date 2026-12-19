"use client";
import { useRouter } from "next/navigation";
import WorkspaceHeader, { useWorkspaceTheme } from "../WorkspaceHeader";
import USCityPicker from "../USCityPicker";
import type { Scenario, Outcome } from "@/lib/scenario";
import ReportMap from "../ReportMap";
import Architecture from "../Architecture";
import Twins from "./Twins";
import CostScenarios from "./CostScenarios";
import { suitability } from "@/lib/discovery/suitability";
import profiles from "@/config/discovery-structures.json";
import { useEffect, useRef, useState } from "react";
import {
  Fingerprint,
  ArrowRight,
  Search,
  SlidersHorizontal,
  Target,
  MapPin,
  ChevronDown,
} from "lucide-react";
import DiscoveryMap, { type City } from "./DiscoveryMap";
import type { Area, Discovery, Concept } from "@/lib/discovery/market";
import { defaults, radii, type XY } from "@/lib/model";
import {
  endcapCosts,
  regionalCosts,
  regionalEstimate,
  amount,
  benchmark,
  calculate,
  costScenarios,
  financialVersion,
  monthlyLines,
  openingLines,
  type Costs,
} from "@/lib/discovery/finance";
import { withinBounds } from "@/lib/spatial";
import "./discovery.css";
const money = (n: number) =>
  n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
const due = [
  "Confirm availability and unit size with the owner or broker",
  "Verify lease terms, zoning, permitted use, licenses and accessibility",
  "Inspect power, plumbing, ventilation, kitchen capacity and parking",
  "Obtain build-out, equipment and insurance quotes",
  "Research customer demand and review the plan with legal and financial advisers",
];
type Entry = {
  title: string;
  url: string;
  gap: number;
  cost: string;
  details?: string;
  snapshot?: {
    model: string;
    size: string;
    property: string;
    budget: string;
    costs: Costs;
    building: string;
    release: string;
  };
  localId?: string;
  city: string;
};
function entries(key: string): Entry[] {
  try {
    return JSON.parse(localStorage.getItem(key) || "[]");
  } catch {
    return [];
  }
}
function download(name: string, data: string, type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 500);
}
function initial(cities: City[]) {
  const p = new URLSearchParams(
      typeof window === "undefined" ? "" : location.search,
    ),
    city = cities.find((c) => c.id === p.get("city")) ?? cities[0];
  let area: Area = { point: city.center, radius: 1 };
  try {
    const raw = JSON.parse(p.get("area") || "null");
    if (
      raw &&
      radii.includes(raw.radius) &&
      Array.isArray(raw.point) &&
      raw.point.length === 2 &&
      raw.point.every(Number.isFinite) &&
      (!raw.polygon ||
        (Array.isArray(raw.polygon) &&
          raw.polygon.length >= 3 &&
          raw.polygon.length <= 64 &&
          raw.polygon.every(
            (p: XY) =>
              Array.isArray(p) &&
              p.length === 2 &&
              p.every(Number.isFinite) &&
              withinBounds(p, city.bounds),
          ))) &&
      withinBounds(raw.point, city.bounds)
    )
      area = raw;
  } catch {}
  const localId =
    typeof window !== "undefined"
      ? new URLSearchParams(location.hash.slice(1)).get("plan")
      : null;
  const stored = localId
    ? [
        ...entries("geojeo.opportunities"),
        ...entries("geojeo.comparisons"),
      ].find(
        (e) => e.localId === localId && e.snapshot?.release === city.release,
      )
    : undefined;
  return {
    snapshot: stored?.snapshot,
    building: p.get("building"),
    city,
    area,
    shared: p.get("run") === "1",
    preferred: p.get("concept"),
    mismatch: !!p.get("release") && p.get("release") !== city.release,
  };
}
export default function DiscoveryWorkspace({ cities }: { cities: City[] }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted ? (
    <Station cities={cities} />
  ) : (
    <main className="dna">Loading discovery workspace…</main>
  );
}
function Station({ cities }: { cities: City[] }) {
  const router = useRouter();
  const { dark, toggleTheme } = useWorkspaceTheme();
  const [start] = useState(() => initial(cities)),
    [city, setCity] = useState(start.city),
    [area, setArea] = useState<Area>(start.area),
    [name, setName] = useState("Study center"),
    [query, setQuery] = useState(""),
    [hits, setHits] = useState<{ name: string; point: XY }[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [simulation, setSimulation] = useState<{
    input: Scenario;
    output: Outcome;
  } | null>(null);
  const [result, setResult] = useState<Discovery | null>(null),
    [category, setCategory] = useState<Concept>("coffee_shop"),
    [building, setBuilding] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(
      start.mismatch
        ? "This link uses an older release. Run discovery to use the current dataset."
        : "",
    ),
    [panel, setPanel] = useState(""),
    [tab, setTab] = useState("Evidence");
  const [model, setModel] = useState(start.snapshot?.model ?? "independent"),
    [size, setSize] = useState(start.snapshot?.size ?? "small"),
    [property, setProperty] = useState(start.snapshot?.property ?? "lease"),
    [budget, setBudget] = useState(start.snapshot?.budget ?? ""),
    [filter, setFilter] = useState(false),
    [industry, setIndustry] = useState("all"),
    [exclude, setExclude] = useState(""),
    [strict, setStrict] = useState(false),
    [costs, setCosts] = useState<Costs>(start.snapshot?.costs ?? {}),
    [saved, setSaved] = useState<Entry[]>(() =>
      entries("geojeo.opportunities"),
    ),
    [compared, setCompared] = useState<Entry[]>(() =>
      entries("geojeo.comparisons"),
    );
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (panel && dialog.current && !dialog.current.open)
      dialog.current.showModal();
  }, [panel]);
  const pending = useRef<AbortController | null>(null);
  function clear() {
    pending.current?.abort();
    setResult(null);
    setBuilding("");
    setBusy(false);
    setMessage("");
    setCosts({});
    setTab("Evidence");
  }
  function locate(next: Area, label = "Selected area") {
    if (
      ![next.point, ...(next.polygon ?? [])].every((p) =>
        withinBounds(p, city.bounds),
      )
    ) {
      setMessage("Select a point inside the study boundary.");
      return;
    }
    clear();
    setArea(next);
    setName(label);
    setQuery("");
    setHits([]);
  }
  function switchCity(id: string) {
    const c = cities.find((c) => c.id === id)!;
    clear();
    setCity(c);
    setArea({ point: c.center, radius: 1 });
    setName("Study center");
    setQuery("");
    setHits([]);
    history.replaceState(null, "", "/discover?city=" + id);
  }
  useEffect(() => {
    if (query.trim().length < 2) {
      setHits([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await fetch(
          "/api/explore?city=" +
            city.id +
            "&search=" +
            encodeURIComponent(query),
          { signal: controller.signal },
        );
        if (!r.ok) throw Error();
        const places = (await r.json()) as {
          name?: string;
          x: number;
          y: number;
        }[];
        setHits(
          [
            ...city.areas.filter((a) =>
              a.name.toLowerCase().includes(query.toLowerCase()),
            ),
            ...places
              .filter((p) => p.name && withinBounds([p.x, p.y], city.bounds))
              .map((p) => ({ name: p.name!, point: [p.x, p.y] as XY })),
          ].slice(0, 8),
        );
      } catch {
        if (!controller.signal.aborted)
          setMessage("Search is unavailable. Select an area on the map.");
      }
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [city, query]);
  async function run(
    preferred?: string | null,
    requestedBuilding?: string | null,
  ) {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/discover", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ city: city.id, ...area }),
          signal: controller.signal,
        }),
        data = await r.json();
      if (!r.ok) throw Error(data.error);
      setResult(data);
      setDrawerOpen(true);
      setCategory(
        data.opportunities.find(
          (o: { category: string }) => o.category === preferred,
        )?.category ??
          data.opportunities[0]?.category ??
          "coffee_shop",
      );
      const restored = data.buildings.some(
        (b: { id: string }) => b.id === requestedBuilding,
      )
        ? requestedBuilding
        : "";
      setBuilding(restored || "");
      setTab(restored ? "Buildings" : "Evidence");
    } catch (e) {
      if (!controller.signal.aborted)
        setMessage(e instanceof Error ? e.message : "Discovery failed.");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  useEffect(() => {
    if (start.shared && !start.mismatch)
      void run(start.preferred, start.snapshot?.building ?? start.building);
    return () => pending.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const options =
    result?.opportunities.filter((o) => {
      const b = benchmark(o.category, model, size, property);
      return (
        (industry === "all" || industry === o.category) &&
        exclude !== o.category &&
        (!strict || o.peers.length >= 5) &&
        (!filter || amount(budget) === null || (b && b.low <= Number(budget)))
      );
    }) ?? [];
  const op = options.find((o) => o.category === category) ?? options[0],
    site = result?.buildings.find((b) => b.id === building),
    bench = op ? benchmark(op.category, model, size, property) : null,
    plan = calculate(costs);
  const range = bench
    ? money(bench.low) + " – " + money(bench.high)
    : "Benchmark unavailable";
  function url() {
    const u = new URL("/discover", location.origin);
    u.searchParams.set("city", city.id);
    u.searchParams.set("area", JSON.stringify(area));
    u.searchParams.set("release", city.release);
    u.searchParams.set("run", "1");
    if (op) u.searchParams.set("concept", op.category);
    if (site) u.searchParams.set("building", site.id);
    return u.href;
  }
  function storeEntry(compare: boolean) {
    if (!op) return;
    const entry = {
      title: op.label,
      url: url(),
      localId: crypto.randomUUID(),
      snapshot: {
        model,
        size,
        property,
        budget,
        costs,
        building,
        release: city.release,
      },
      gap: op.gap,
      cost: range,
      details:
        op.peers.length +
        " peers · " +
        result?.buildingCount +
        " screened structures" +
        (site ? " · " + (site.address || site.id) : "") +
        (plan.capital !== null
          ? " · modeled capital " + money(plan.capital)
          : ""),
      city: city.name,
    };
    const next = [
      entry,
      ...(compare ? compared : saved).filter((v) => v.url !== entry.url),
    ].slice(0, compare ? 4 : 50);
    try {
      localStorage.setItem(
        compare ? "geojeo.comparisons" : "geojeo.opportunities",
        JSON.stringify(next),
      );
      if (compare) setCompared(next);
      else setSaved(next);
      setPanel(compare ? "Compare" : "Saved Locations");
    } catch {
      setMessage("Browser storage unavailable.");
    }
  }
  function select(c: Concept) {
    setCategory(c);
    setBuilding("");
    setCosts({});
    setTab("Evidence");
  }
  function selectSite(id: string) {
    setBuilding(id);
    setTab("Buildings");
  }
  const report = {
    title: "GeoJeo Business Opportunity Intelligence Report",
    city: city.name,
    areaName: name,
    result,
    category: op?.category,
    site: site?.id,
    benchmark: {
      version: financialVersion,
      verified: "2026-12-17",
      currency: "USD",
      scenario: bench,
      rangeMidpoint: bench ? (bench.low + bench.high) / 2 : null,
    },
    userAssumptions: { model, size, property, budget, costs },
    openingBenchmarkItems: model === "franchise" && bench ? endcapCosts : null,
    regionalBenchmarks: regionalCosts,
    financialPlan: plan,
    scenarios: costScenarios(costs, budget),
    suitability: site && op ? suitability(site, op.category) : null,
    checklist: [...due, ...(op ? profiles.checks[op.category] : [])],
    simulation,
    structureProfileVersion: profiles.version,
    source: "Overture Maps " + city.release,
    limitations:
      "Mapping coverage varies. Market representation cannot establish demand. Unit size, vacancy, zoning and utilities require verification.",
  };
  function exportCSV() {
    const rows = [
      [
        "City",
        "Release",
        "Category",
        "Observed",
        "Expected",
        "Gap",
        "Peers",
        "Buildings",
        "Capital low USD",
        "Capital high USD",
        "Financial source",
        "Version",
      ],
      ...options.map((o) => {
        const b = benchmark(o.category, model, size, property);
        return [
          city.name,
          city.release,
          o.label,
          o.observed,
          o.expected,
          o.gap,
          o.peers.length,
          result?.buildingCount,
          b?.low,
          b?.high,
          b?.source,
          financialVersion,
        ];
      }),
    ];
    download(
      "geojeo-opportunities.csv",
      rows
        .map((row) =>
          row
            .map((v) => '"' + String(v ?? "").replaceAll('"', '""') + '"')
            .join(","),
        )
        .join("\r\n"),
      "text/csv",
    );
  }
  function field(k: string) {
    return (
      <label key={k}>
        {k}
        <input
          aria-label={k}
          type="number"
          min="0"
          placeholder="Enter amount"
          value={costs[k] ?? ""}
          onChange={(e) => setCosts({ ...costs, [k]: e.target.value })}
        />
      </label>
    );
  }
  return (
    <>
      <WorkspaceHeader
        scenario={{
          city: city.id,
          point: area.point,
          prefs: {
            category: op?.category ?? category,
            radius: area.radius,
            weights: defaults,
          },
        }}
        city={city.name}
        dark={dark}
        toggleTheme={toggleTheme}
        compareCount={compared.length}
        active={
          panel === "Compare"
            ? "compare"
            : panel === "Saved Locations"
              ? "saved"
              : panel === "About the Data"
                ? "about"
                : "discover"
        }
        onNavigate={(key) => {
          if (key === "explore") router.push("/?city=" + city.id);
          else
            setPanel(
              {
                discover: "",
                compare: "Compare",
                saved: "Saved Locations",
                about: "About the Data",
              }[key],
            );
        }}
      />
      <main className="dna">
        <div className="dna-body">
          <div className="dna-heading toolbar-title">
            <Fingerprint size={19} />
            <h1>Discover opportunities</h1>
            <USCityPicker
              label={city.name + ", TX"}
              onSelect={(id) =>
                cities.some((c) => c.id === id)
                  ? switchCity(id)
                  : router.push("/discover?city=" + id)
              }
            />
          </div>
          {message && (
            <p role="status" className="dna-status">
              {message}
            </p>
          )}
          <div className={"dna-layout" + (result ? " has-results" : "")}>
            <details className="dna-controls" open>
              <summary className="panel-title">
                <SlidersHorizontal size={17} />
                <span>Analysis controls</span>
                <ChevronDown size={16} />
              </summary>
              <div className="dna-toolbar">
                <label className="dna-search">
                  <span>
                    <Search size={14} /> Neighborhood or address
                  </span>
                  <input
                    value={query}
                    placeholder={city.name + " · " + name}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  {hits.length > 0 && (
                    <div className="dna-suggestions">
                      {hits.map((h, i) => (
                        <button
                          key={i}
                          onClick={() =>
                            locate(
                              { point: h.point, radius: area.radius },
                              h.name,
                            )
                          }
                        >
                          {h.name}
                        </button>
                      ))}
                    </div>
                  )}
                </label>
                <label>
                  Straight-line radius
                  <select
                    value={area.radius}
                    onChange={(e) =>
                      locate(
                        { point: area.point, radius: +e.target.value },
                        name,
                      )
                    }
                  >
                    {radii.map((r) => (
                      <option key={r} value={r}>
                        {r} mi
                      </option>
                    ))}
                  </select>
                </label>
                <button onClick={() => setPanel("Preferences")}>
                  Preferences
                </button>
                <button
                  className="dna-primary"
                  disabled={busy}
                  onClick={() => run()}
                >
                  <Fingerprint size={17} />
                  {busy ? "Comparing markets…" : "Discover opportunities"}
                </button>
              </div>
            </details>
            <div className="dna-map-card">
              <div className="map-heading">
                <div>
                  <MapPin size={16} />
                  <h2>Study area</h2>
                </div>
                <span>{city.name}</span>
              </div>
              <DiscoveryMap
                key={city.id}
                city={city}
                area={area}
                result={result}
                category={op?.category}
                building={building}
                onArea={locate}
                onBuilding={selectSite}
              />
              <div className="dna-legend">
                <span>Study boundary</span>
                {op && (
                  <>
                    <span>● Candidate building</span>
                    <span>● Competitor</span>
                    <span>● Complementary</span>
                  </>
                )}
              </div>
            </div>
            <aside
              className={"dna-results-panel" + (drawerOpen ? "" : " folded")}
            >
              <div className="panel-title">
                <Target size={17} />
                <h2>Ranked opportunities</h2>
                {result && <span className="count">{options.length}</span>}
                <button
                  className="drawer-toggle"
                  aria-label="Toggle opportunity drawer"
                  aria-expanded={drawerOpen}
                  onClick={() => setDrawerOpen(!drawerOpen)}
                >
                  <ChevronDown size={16} />
                </button>
              </div>
              <div
                className="dna-results"
                hidden={!drawerOpen}
                aria-live="polite"
              >
                {!result ? (
                  <>
                    <Fingerprint className="dna-symbol" />
                    <h2>What could open here?</h2>
                    <p>
                      Choose a radius or draw an area on the map, then run
                      discovery to see which businesses are underrepresented.
                    </p>
                  </>
                ) : (
                  <>
                    {!options.length && <h3>No qualifying opportunities</h3>}
                    <p>
                      {result.target.total.toLocaleString()} mapped places ·{" "}
                      {result.target.diversity} categories ·{" "}
                      {result.target.km2.toFixed(2)} km²
                    </p>
                    {!options.length && (
                      <p>
                        Try a different radius, area or preference. A result
                        needs at least three comparable markets and a consistent
                        category gap.
                      </p>
                    )}
                    {options.map((o) => (
                      <button
                        key={o.category}
                        className={
                          "dna-option " +
                          (o.category === op?.category ? "chosen" : "")
                        }
                        onClick={() => select(o.category)}
                      >
                        <strong>{o.label}</strong>
                        <small>
                          {o.observed} mapped · {o.expected.toFixed(1)} expected
                        </small>
                        <span>
                          {Math.round(o.gap * 100)}% below peers{" "}
                          <ArrowRight size={14} />
                        </span>
                      </button>
                    ))}
                    {op && (
                      <>
                        <div className="dna-tabs">
                          {["Evidence", "Buildings", "Costs"].map((t) => (
                            <button
                              key={t}
                              aria-pressed={tab === t}
                              onClick={() => setTab(t)}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                        {tab === "Evidence" && (
                          <>
                            <h3>Why this opportunity?</h3>
                            <details>
                              <summary>Ranking factors</summary>
                              <p>
                                Representation gap (55%) ·{" "}
                                {Math.round(op.evidence.gap * 100)}%<br />
                                Median peer similarity (25%) ·{" "}
                                {Math.round(op.evidence.similarity * 100)}%
                                <br />
                                Complementary place share (10%) ·{" "}
                                {Math.round(op.evidence.complements * 100)}%
                                <br />
                                Classified place share (10%) ·{" "}
                                {Math.round(op.evidence.classified * 100)}%
                              </p>
                            </details>
                            <p>
                              This area has <b>{op.observed}</b> mapped{" "}
                              {op.label.toLowerCase()} businesses. Across{" "}
                              {op.peers.length} comparable markets, the expected
                              count is <b>{op.expected.toFixed(1)}</b> after
                              adjusting for commercial activity.
                            </p>
                            <p>
                              Middle half of peer estimates ·{" "}
                              {op.lower.toFixed(1)}–{op.upper.toFixed(1)}
                            </p>
                            <details>
                              <summary>
                                Neighborhood Twins ({op.peers.length})
                              </summary>
                              <Twins
                                city={city}
                                cities={cities}
                                result={result}
                                op={op}
                              />
                              {op.peers.map((p) => (
                                <p key={p.point.join()}>
                                  <a
                                    href={
                                      "/discover?city=" +
                                      p.city +
                                      "&run=1&area=" +
                                      encodeURIComponent(
                                        JSON.stringify({
                                          point: p.point,
                                          radius: p.radius,
                                        }),
                                      )
                                    }
                                  >
                                    {cities.find((c) => c.id === p.city)?.name}{" "}
                                    ·{" "}
                                    {p.point
                                      .map((n) => n.toFixed(3))
                                      .join(", ")}
                                  </a>
                                  <br />
                                  {Math.round(p.score * 100)}% similarity ·{" "}
                                  {p.count} of {p.total} places
                                </p>
                              ))}
                            </details>
                            <details>
                              <summary>Commercial fingerprint</summary>
                              {Object.entries(result.target.sectors)
                                .filter(([, n]) => n)
                                .sort((a, b) => b[1] - a[1])
                                .map(([k, n]) => (
                                  <div className="dna-stat" key={k}>
                                    <span>{k.replaceAll("_", " ")}</span>
                                    <b>{n}</b>
                                  </div>
                                ))}
                            </details>
                          </>
                        )}
                        {tab === "Buildings" && (
                          <>
                            <h3>
                              {result.buildingCount} mapped food-service
                              structures
                            </h3>
                            <p>
                              The nearest {result.buildings.length} are shown.
                              Mapped occupants provide evidence of food-service
                              use. Availability and leasable space require
                              verification.
                            </p>
                            <label>
                              <input type="checkbox" disabled /> Verified
                              availability only · no listings connected
                            </label>
                            <label>
                              Inspect a structure
                              <select
                                value={building}
                                onChange={(e) => selectSite(e.target.value)}
                              >
                                <option value="">Choose a building</option>
                                {[...result.buildings]
                                  .sort(
                                    (a, b) =>
                                      suitability(b, op.category).score -
                                      suitability(a, op.category).score,
                                  )
                                  .map((b) => (
                                    <option key={b.id} value={b.id}>
                                      {b.address ||
                                        b.occupants.find((p) => p.name)?.name ||
                                        b.id}
                                    </option>
                                  ))}
                              </select>
                            </label>
                            {site && (
                              <>
                                <h3>{site.address || "Mapped structure"}</h3>
                                <p>
                                  {site.area.toLocaleString()} ft² footprint ·{" "}
                                  {site.kind ||
                                    site.subtype ||
                                    "Classification unknown"}{" "}
                                  · {site.floors ?? "Unknown"} floors
                                </p>
                                <p>
                                  Mapped occupants ·{" "}
                                  {site.occupants
                                    .map((p) => p.name || p.id)
                                    .join(", ")}
                                </p>
                                <p>
                                  Screening evidence ·{" "}
                                  {suitability(site, op.category).score}/100.
                                  Food-service occupancy contributes 40 points,
                                  mapped commercial classification 30 and a
                                  same-concept occupant 30.{" "}
                                  {suitability(site, op.category).direct
                                    ? "A matching business type is mapped here."
                                    : "A different food-service use is mapped here."}
                                </p>
                                <small>Overture ID {site.id}</small>
                                <p>
                                  Mapped road length within 500 m ·{" "}
                                  {site.nearbyRoadKm == null
                                    ? "Unavailable"
                                    : site.nearbyRoadKm.toFixed(1) + " km"}
                                  . Property availability · Unverified.
                                </p>
                                <p>
                                  {profiles.checks[op.category].join(". ")}.
                                </p>
                                <p>
                                  Confirm unit size, ventilation, utilities and
                                  permitted use on site.
                                </p>
                              </>
                            )}
                          </>
                        )}
                        {tab === "Costs" && (
                          <>
                            <h3>Startup capital</h3>
                            <strong className="dna-price">{range}</strong>
                            {bench && (
                              <p>
                                {bench.name} ·{" "}
                                {money((bench.low + bench.high) / 2)} range
                                midpoint. {bench.scope}.{" "}
                                <a
                                  href={bench.source}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  {bench.date}
                                </a>
                              </p>
                            )}
                            {amount(budget) !== null && bench && (
                              <p>
                                {Number(budget) < bench.low
                                  ? money(bench.low - Number(budget)) +
                                    " below the low estimate"
                                  : Number(budget) >= bench.high
                                    ? "Budget covers the published range"
                                    : "Budget falls inside the published range"}
                              </p>
                            )}
                            <details>
                              <summary>Estimate rent and payroll</summary>
                              <p>
                                Use your own unit size and monthly staff hours.
                                The regional inputs are historical reference
                                rates.
                              </p>
                              {field("Proposed unit size (ft²)")}
                              {field("Counter staff hours per month")}
                              <p>
                                Base rent · $27.10/ft²/year, before taxes,
                                insurance and maintenance.{" "}
                                <a href={regionalCosts.rent.source}>
                                  Austin retail, Q4 2025
                                </a>
                                <br />
                                Counter wages · $13.83/hour before payroll taxes
                                and benefits.{" "}
                                <a href={regionalCosts.wage.source}>
                                  BLS, May 2023
                                </a>
                              </p>
                              <button
                                onClick={() => {
                                  const r = regionalEstimate(
                                    costs["Proposed unit size (ft²)"],
                                    costs["Counter staff hours per month"],
                                  );
                                  setCosts({
                                    ...costs,
                                    ...(r.rent !== null && property === "lease"
                                      ? { Rent: r.rent.toFixed(2) }
                                      : {}),
                                    ...(r.payroll !== null
                                      ? { Payroll: r.payroll.toFixed(2) }
                                      : {}),
                                  });
                                }}
                              >
                                Use regional estimates
                              </button>
                              <p>
                                Monthly base rent ·{" "}
                                {amount(costs.Rent) === null
                                  ? "Needs input"
                                  : money(Number(costs.Rent))}
                                <br />
                                Monthly wages ·{" "}
                                {amount(costs.Payroll) === null
                                  ? "Needs input"
                                  : money(Number(costs.Payroll))}
                              </p>
                            </details>
                            <details>
                              <summary>Build a local cost scenario</summary>
                              <p>
                                Enter quotes in USD. Use zero for expenses you
                                have ruled out. This independent calculation
                                replaces the benchmark when complete.
                              </p>
                              <b>One-time opening expenses</b>
                              {openingLines.map(field)}
                              <b>Monthly operating expenses</b>
                              {monthlyLines.map(field)}
                              {[
                                ["reserveMonths", "Working capital (months)"],
                                [
                                  "contingency",
                                  "Contingency on opening costs (%)",
                                ],
                                ["fixed", "Fixed monthly expenses ($)"],
                                ["sale", "Average sale ($)"],
                                ["margin", "Contribution margin (%)"],
                              ].map(([k, l]) => (
                                <label key={k}>
                                  {l}
                                  <input
                                    type="number"
                                    min="0"
                                    value={costs[k] ?? ""}
                                    onChange={(e) =>
                                      setCosts({
                                        ...costs,
                                        [k]: e.target.value,
                                      })
                                    }
                                  />
                                </label>
                              ))}
                              <p>
                                Monthly operations ·{" "}
                                {plan.monthly === null
                                  ? "Needs inputs"
                                  : money(plan.monthly)}
                                <br />
                                Opening capital with reserve ·{" "}
                                {plan.capital === null
                                  ? "Needs inputs"
                                  : money(plan.capital)}
                                <br />
                                Monthly break-even sales ·{" "}
                                {plan.transactions ?? "Needs inputs"}
                              </p>
                            </details>
                            <details>
                              <summary>
                                Compare low, base and high costs
                              </summary>
                              <CostScenarios
                                costs={costs}
                                budget={budget}
                                onChange={setCosts}
                              />
                            </details>
                          </>
                        )}
                        <div className="dna-commands">
                          <button onClick={() => storeEntry(false)}>
                            Save
                          </button>
                          <button onClick={() => storeEntry(true)}>
                            Compare
                          </button>
                          <button
                            onClick={() => {
                              let matched = null;
                              try {
                                const runs = JSON.parse(
                                  localStorage.getItem(
                                    "geojeo:scenarios:1:" + city.id,
                                  ) || "[]",
                                ) as { input: Scenario; output: Outcome }[];
                                matched =
                                  runs.find(
                                    (r) =>
                                      r.output.release === city.release &&
                                      r.input.point.join() ===
                                        area.point.join() &&
                                      r.input.radius === area.radius &&
                                      r.input.category === op.category,
                                  ) ?? null;
                              } catch {}
                              setSimulation(matched);
                              setPanel("Report");
                            }}
                          >
                            Report & exports
                          </button>
                        </div>
                      </>
                    )}
                  </>
                )}
              </div>
            </aside>
          </div>
        </div>
        {panel && (
          <dialog
            ref={dialog}
            onCancel={() => setPanel("")}
            aria-label={panel}
            className="dna-dialog"
            onKeyDown={(e) => {
              if (e.key === "Escape") setPanel("");
            }}
          >
            <div className="dna-dialog-head">
              <h2>{panel}</h2>
              <button autoFocus onClick={() => setPanel("")}>
                Close
              </button>
            </div>
            {panel === "Preferences" && (
              <div className="dna-fields">
                <label>
                  Available capital (USD)
                  <input
                    type="number"
                    min="0"
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                  />
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={filter}
                    onChange={(e) => setFilter(e.target.checked)}
                  />{" "}
                  Show concepts within my budget at the low estimate
                </label>
                {[
                  [
                    "Business model",
                    model,
                    setModel,
                    ["independent", "franchise"],
                  ],
                  ["Format", size, setSize, ["small", "large"]],
                  ["Property", property, setProperty, ["lease", "purchase"]],
                  [
                    "Include industry",
                    industry,
                    setIndustry,
                    ["all", "coffee_shop", "bakery"],
                  ],
                  [
                    "Exclude industry",
                    exclude,
                    setExclude,
                    ["", "coffee_shop", "bakery"],
                  ],
                ].map(([l, v, set, choices]) => (
                  <label key={String(l)}>
                    {String(l)}
                    <select
                      value={String(v)}
                      onChange={(e) =>
                        (set as (s: string) => void)(e.target.value)
                      }
                    >
                      {(choices as string[]).map((x) => (
                        <option value={x} key={x}>
                          {x.replaceAll("_", " ") || "None"}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                <label>
                  <input
                    type="checkbox"
                    checked={strict}
                    onChange={(e) => setStrict(e.target.checked)}
                  />{" "}
                  Require at least five peers
                </label>
                <button className="dna-primary" onClick={() => setPanel("")}>
                  Apply preferences
                </button>
              </div>
            )}
            {(panel === "Saved Locations" || panel === "Compare") && (
              <>
                {(panel === "Compare" ? compared : saved).length === 0 ? (
                  <p>Choose a discovery result to add it here.</p>
                ) : (
                  (panel === "Compare" ? compared : saved).map((v) => (
                    <p key={v.url}>
                      <a href={v.url + (v.localId ? "#plan=" + v.localId : "")}>
                        {v.title} · {v.city}
                      </a>
                      <br />
                      {Math.round(v.gap * 100)}% representation gap · {v.cost}
                      <br />
                      {v.details}
                    </p>
                  ))
                )}
              </>
            )}
            {panel === "About the Data" && (
              <>
                <Architecture />
                <p>
                  GeoJeo compares equally sized areas using real mapped
                  establishments, buildings and roads. Similarity excludes the
                  category under investigation. Only consistent gaps across
                  three or more distinct peer markets qualify.
                </p>
                <p>
                  Release {city.release}. Data coverage varies across
                  neighborhoods. Verify demand, property availability and costs
                  independently.
                </p>
                <a href="https://docs.overturemaps.org/">
                  Overture Maps documentation
                </a>
              </>
            )}
            {panel === "Report" && result && op && (
              <>
                <div className="dna-commands">
                  <button onClick={() => window.print()}>Print / PDF</button>
                  <button onClick={exportCSV}>CSV</button>
                  <button
                    onClick={() =>
                      download(
                        "geojeo-opportunity.json",
                        JSON.stringify(report, null, 2),
                        "application/json",
                      )
                    }
                  >
                    JSON
                  </button>
                  <button
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(url());
                        setMessage("Geographic analysis link copied.");
                      } catch {
                        setMessage(url());
                      }
                      setPanel("");
                    }}
                  >
                    Share area
                  </button>
                </div>
                <h3>{report.title}</h3>
                <p>
                  {city.name} · {op.label} ·{" "}
                  {new Date(result.analyzedAt).toLocaleDateString()}
                </p>
                <p>
                  Center {area.point.join(", ")} ·{" "}
                  {result.target.km2.toFixed(2)} km² · {result.target.total}{" "}
                  mapped places · {result.target.diversity} categories
                </p>
                <h3>Executive summary</h3>
                <p>
                  {op.label} has {op.observed} mapped businesses in this study
                  area, {Math.round(op.gap * 100)}% below its peer benchmark.
                  Discovery score {Math.round(op.score * 100)}/100.
                </p>
                <ReportMap
                  points={[...op.points, { point: area.point, role: "Site" }]}
                />
                <h3>Market DNA</h3>
                <p>
                  {Math.round(result.target.classified * 100)}% of
                  establishments have a primary category.{" "}
                  {Math.round(result.target.total / result.target.km2)} mapped
                  places per km².
                </p>
                <table>
                  <tbody>
                    {Object.entries(result.target.sectors)
                      .filter(([, count]) => count)
                      .sort((a, b) => b[1] - a[1])
                      .map(([sector, count]) => (
                        <tr key={sector}>
                          <td>{sector.replaceAll("_", " ")}</td>
                          <td>{count}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
                <h3>Opportunity score breakdown</h3>
                <p>
                  Market gap (55%) · {Math.round(op.gap * 100)}%. Peer
                  similarity (25%) · {Math.round(op.evidence.similarity * 100)}
                  %. Complementary share (10%) ·{" "}
                  {Math.round(op.evidence.complements * 100)}%. Classified share
                  (10%) · {Math.round(op.evidence.classified * 100)}%.
                </p>
                <h3>Market evidence</h3>
                <p>
                  {op.observed} observed against {op.expected.toFixed(1)}{" "}
                  expected. Middle half of peer estimates {op.lower.toFixed(1)}–
                  {op.upper.toFixed(1)}.
                </p>
                {op.peers.map((p) => (
                  <div key={p.point.join()}>
                    {p.city} · {p.point.map((n) => n.toFixed(3)).join(", ")} ·{" "}
                    {Math.round(p.score * 100)}% similarity · {p.count} mapped{" "}
                    {op.label.toLowerCase()} businesses
                  </div>
                ))}
                <p>
                  {op.points.filter((p) => p.role === "Complementary").length}{" "}
                  mapped complementary establishments. Peer matching compares
                  background sectors and geographic density at comparable
                  scales. Other qualifying concepts:{" "}
                  {options
                    .filter((o) => o !== op)
                    .map((o) => o.label)
                    .join(", ") || "none"}
                  .
                </p>
                <h3>Commercial structures</h3>
                <p>
                  {result.buildingCount} structures with food-service evidence.
                  Availability unknown.
                </p>
                {(site ? [site] : result.buildings.slice(0, 3)).map((b) => (
                  <p key={b.id}>
                    {b.address || b.occupants[0]?.name} · {b.area} ft² footprint
                    · {b.id}
                    <br />
                    {b.point.map((n) => n.toFixed(6)).join(", ")} ·{" "}
                    {b.kind || b.subtype || "Unknown classification"}. Mapped
                    occupants:{" "}
                    {b.occupants.map((p) => p.name || p.id).join(", ")}. Unit
                    size, availability and zoning require verification.
                  </p>
                ))}
                {simulation && (
                  <>
                    <h3>Saved simulation at this site</h3>
                    <p>
                      {simulation.input.edits.length} geographic changes ·
                      original score{" "}
                      {simulation.output.before.score ?? "Unavailable"} ·
                      simulated score{" "}
                      {simulation.output.after.score ?? "Unavailable"}.
                      Competitors {simulation.output.before.metrics.competitors}{" "}
                      → {simulation.output.after.metrics.competitors}. Baseline
                      percentiles are fixed.
                    </p>
                  </>
                )}
                <h3>Financial scenario</h3>
                <p>
                  {range}.{" "}
                  {bench && (
                    <a href={bench.source}>
                      {bench.name} · {bench.date}
                    </a>
                  )}
                </p>
                {bench && (
                  <p>
                    Range midpoint · {money((bench.low + bench.high) / 2)}.{" "}
                    {bench.scope}.
                  </p>
                )}
                {model === "franchise" && bench && (
                  <table>
                    <thead>
                      <tr>
                        <th>Opening item</th>
                        <th>Low</th>
                        <th>Midpoint</th>
                        <th>High</th>
                      </tr>
                    </thead>
                    <tbody>
                      {endcapCosts.map(([k, lo, hi]) => (
                        <tr key={k}>
                          <td>{k}</td>
                          <td>{money(lo)}</td>
                          <td>{money((lo + hi) / 2)}</td>
                          <td>{money(hi)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                <p>
                  Local recurring assumptions use a quoted monthly amount or the
                  historical{" "}
                  <a href={regionalCosts.rent.source}>Austin base rent</a> and{" "}
                  <a href={regionalCosts.wage.source}>counter wage</a>{" "}
                  references.
                </p>
                {Object.entries(costs).map(([k, v]) => (
                  <div key={k}>
                    {k} · {v} (user assumption)
                  </div>
                ))}
                <p>
                  Monthly expenses ·{" "}
                  {plan.monthly === null
                    ? "Inputs required"
                    : money(plan.monthly)}
                  <br />
                  Budget ·{" "}
                  {amount(budget) === null
                    ? "Unspecified"
                    : money(Number(budget))}
                  <br />
                  Modeled capital ·{" "}
                  {plan.capital === null
                    ? "Inputs required"
                    : money(plan.capital)}
                </p>
                {plan.transactions !== null && (
                  <p>
                    Hypothetical break-even · {plan.transactions} transactions
                    per month at the supplied contribution margin.
                  </p>
                )}
                <h3>Itemized budget scenarios</h3>
                <CostScenarios costs={costs} budget={budget} />
                <h3>Due diligence</h3>
                <ul>
                  {report.checklist.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
                <p>
                  Overture Maps {result.release}, extracted {result.extracted}.{" "}
                  {result.settings.schema} · Financial registry{" "}
                  {financialVersion}. {report.limitations}
                </p>
              </>
            )}
          </dialog>
        )}
      </main>
    </>
  );
}
