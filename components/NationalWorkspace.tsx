"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useMemo } from "react";
import {
  Compass,
  Bookmark,
  Fingerprint,
  Target,
  PanelRightClose,
  PanelRightOpen,
  SlidersHorizontal,
  GitCompareArrows,
  Printer,
  Share2,
} from "lucide-react";
import WorkspaceHeader, { useWorkspaceTheme } from "./WorkspaceHeader";
import type { MultiPolygon } from "geojson";
import OpportunityDecision from "./OpportunityDecision";
import type { mapSites } from "@/lib/site-anchors";
import type { CityArea } from "@/lib/city-areas";
import { workspaceLink, type Preferences } from "@/lib/workspace-link";
import { scopedAreas, type AreaScope } from "@/lib/area-scope";

import { Dialog } from "./Dialog";
import MarketCharts, { Bars, ComparisonBars } from "./MarketCharts";
import NationalMap from "./NationalMap";
import USCityPicker from "./USCityPicker";
import type { USCity, countyMarket, cityMarket } from "@/lib/us-cities";
type Market = ReturnType<typeof countyMarket>;
type Entry = {
  id: string;
  name: string;
  county: string;
  total: number | null;
  scope?: string;
  mapped?: number;
  business?: string;
  observed?: number;
  query?: string;
};
export default function NationalWorkspace({
  city,
  profile,
  market,
  discover,
  outline,
  sites,
  areas: municipalAreas,
  fringe,
  detailed,
  prefs,
}: {
  city: USCity;
  profile: ReturnType<typeof cityMarket>;
  market: Market;
  discover: boolean;
  outline: MultiPolygon | null;
  sites: ReturnType<typeof mapSites>;
  areas: CityArea[];
  fringe: CityArea[];
  detailed: boolean;
  prefs?: Preferences;
}) {
  const router = useRouter(),
    { dark, toggleTheme } = useWorkspaceTheme(),
    [panel, setPanel] = useState(""),
    [saved, setSaved] = useState<Entry[]>([]),
    [compared, setCompared] = useState<Entry[]>([]),
    [msg, setMsg] = useState("");
  const params = useSearchParams();
  const [citySelection, setCitySelection] = useState(0);
  const streetCenter = useMemo(() => {
    const busiest = municipalAreas.reduce<CityArea | null>(
      (best, area) => (!best || area[4] > best[4] ? area : best),
      null,
    );
    return busiest
      ? ([busiest[2], busiest[3]] as [number, number])
      : city.point;
  }, [municipalAreas, city.point]);
  const category = Math.max(
    0,
    profile?.counts.findIndex(
      (c) => c.key === (params.get("category") ?? prefs?.category),
    ) ?? 0,
  );
  const [drawer, setDrawer] = useState(true),
    [filters, setFilters] = useState(true);
  const [simulator, openSimulator] = useState(false),
    [change, setChange] = useState(1);
  const requestedScope = params.get("scope");
  const scope: AreaScope =
    requestedScope === "municipal" || requestedScope === "outskirts"
      ? requestedScope
      : "combined";
  function changeView(changes: Record<string, string | null>) {
    const url = new URL(window.location.href);
    for (const [k, v] of Object.entries(changes)) {
      if (v === null) url.searchParams.delete(k);
      else url.searchParams.set(k, v);
    }
    window.history.replaceState(null, "", url.pathname + url.search);
  }
  const areas = useMemo(
    () => scopedAreas(municipalAreas, fringe, scope),
    [municipalAreas, fringe, scope],
  );
  const selectedIndex = areas.findIndex(
    (a) => a[0] + "," + a[1] === params.get("cell"),
  );
  const selected = selectedIndex < 0 ? null : selectedIndex;
  const [selectionVersion, setSelectionVersion] = useState(0);
  function select(index: number | null) {
    setSelectionVersion((v) => v + 1);
    const a = index === null ? undefined : areas[index];
    if (index !== null) setDrawer(true);
    changeView({ cell: a ? a[0] + "," + a[1] : null });
  }
  const scopeTotal = areas.reduce((n, a) => n + a[4], 0),
    scopeCount = areas.reduce((n, a) => n + a[5 + category], 0);
  const scopeName =
    scope === "combined"
      ? "City and outskirts"
      : scope === "municipal"
        ? "City limits"
        : "Outskirts only";
  const concept = profile?.counts[category];
  const area = selected === null ? null : areas[selected];
  const ranked = useMemo(
    () =>
      areas
        .map((a, index) => {
          const expected = scopeTotal ? (a[4] * scopeCount) / scopeTotal : 0;
          return {
            index,
            gap: expected - a[category + 5],
          };
        })
        .sort((a, b) => b.gap - a.gap || a.index - b.index),
    [areas, scopeTotal, scopeCount, category],
  );
  const areaSites = useMemo(
    () =>
      areas.map((a) => {
        if (!sites || !concept) return null;
        const key = a[0] + "," + a[1];
        const municipal = sites.municipal[key]?.[concept.key];
        const outskirts = sites.outskirts[key]?.[concept.key];
        const index =
          scope === "outskirts"
            ? outskirts
            : scope === "municipal"
              ? municipal
              : (municipal ?? outskirts);
        return index === undefined ? null : sites.anchors[index];
      }),
    [areas, sites, concept, scope],
  );
  const rankedAreas = useMemo(
    () =>
      ranked
        .filter((r) => r.gap > 0 && (!sites || areaSites[r.index]))
        .slice(0, 6),
    [ranked, sites, areaSites],
  );
  const topAreas = useMemo(
    () => rankedAreas.map((r) => r.index),
    [rankedAreas],
  );
  const [streetNames, setStreetNames] = useState<Record<string, string>>({});
  const keys = useMemo(
    () =>
      [...new Set([...topAreas, ...(selected === null ? [] : [selected])])]
        .filter((i) => !sites?.names[areaSites[i]?.[3] ?? ""])
        .map((i) => areas[i][2] + "," + areas[i][3])
        .join(";"),
    [topAreas, selected, areas, areaSites, sites],
  );
  useEffect(() => {
    const ctl = new AbortController();
    for (const key of keys.split(";").filter(Boolean)) {
      fetch(
        "/api/opportunity?" +
          new URLSearchParams({
            category: concept?.key ?? "coffee_shop",
            point: key,
          }),
        { signal: ctl.signal },
      )
        .then((r) => (r.ok ? r.json() : null))
        .then((v) => {
          if (v?.name && !ctl.signal.aborted)
            setStreetNames((old) => ({ ...old, [key]: v.name }));
        })
        .catch(() => {});
    }
    return () => ctl.abort();
  }, [keys, concept?.key]);
  function label(i: number) {
    const a = areas[i],
      site = areaSites[i];
    return (
      (site && sites?.names[site[3]]) ||
      streetNames[a[2] + "," + a[3]] ||
      (site?.[1] ?? a[3]).toFixed(4) + ", " + (site?.[0] ?? a[2]).toFixed(4)
    );
  }
  const selectedRank = selected === null ? -1 : topAreas.indexOf(selected);
  const observed = area ? area[5 + category] : profile ? scopeCount : undefined;
  const total = area ? area[4] : scopeTotal;
  const validChange =
    Number.isInteger(change) && observed !== undefined && change >= -observed;
  const page = discover ? "/discover" : "/";
  const studyLink = discover
    ? "/discover?coverage=study&city=" + city.id
    : workspaceLink(city.id, {
        category: concept?.key ?? "coffee_shop",
        radius: prefs?.radius ?? 1,
        weights: prefs?.weights ?? [30, 25, 20, 15, 10],
      });
  useEffect(() => {
    for (const [key, set] of [
      ["saved", setSaved],
      ["compare", setCompared],
    ] as const) {
      try {
        const x = JSON.parse(localStorage.getItem("geojeo:us:" + key) || "[]");
        if (Array.isArray(x)) set(x);
      } catch {}
    }
  }, []);
  function add(key: "saved" | "compare") {
    const before = key === "saved" ? saved : compared,
      set = key === "saved" ? setSaved : setCompared;
    const entry = {
      id: city.id,
      query: new URLSearchParams({
        ...Object.fromEntries(params),
        city: city.id,
      }).toString(),
      name: city.name + ", " + city.state,
      county: market.county?.name ?? "",
      total: market.county?.total ?? null,
      scope: area ? scopeName + " · " + label(selected!) : scopeName,
      mapped: profile ? total : undefined,
      business: concept?.key.replaceAll("_", " "),
      observed,
    };
    const next = [
      entry,
      ...before.filter(
        (e) => e.id !== city.id || (e.query && e.query !== entry.query),
      ),
    ].slice(0, key === "saved" ? 50 : 4);
    try {
      localStorage.setItem("geojeo:us:" + key, JSON.stringify(next));
      set(next);
      setPanel(key);
    } catch {
      setMsg("Browser storage is unavailable.");
    }
  }
  return (
    <>
      <WorkspaceHeader
        scenario={{ city: city.id }}
        onSimulate={() => {
          setChange(1);
          openSimulator(true);
        }}
        city={city.name}
        dark={dark}
        toggleTheme={toggleTheme}
        compareCount={compared.length}
        active={
          panel === "compare" || panel === "saved" || panel === "about"
            ? panel
            : discover
              ? "discover"
              : "explore"
        }
        onNavigate={(k) => {
          if (k === "explore" || k === "discover") {
            setPanel("");
            router.push(
              (k === "discover" ? "/discover" : "/") +
                "?" +
                new URLSearchParams({
                  city: city.id,
                  ...Object.fromEntries(params),
                }),
            );
          } else setPanel(k);
        }}
      />
      <main className="national-workspace market-station">
        <div className="station-toolbar">
          <div className="toolbar-title">
            {discover ? <Fingerprint size={18} /> : <Compass size={18} />}
            <h1>{discover ? "Discover opportunities" : "Location explorer"}</h1>
            <USCityPicker
              label={city.name + ", " + city.state}
              onSelect={(id) => {
                if (id === city.id) setCitySelection((n) => n + 1);
                router.push(page + "?city=" + id);
              }}
            />
          </div>
          <div className="actions">
            <button
              className="outline"
              aria-label="Save city"
              onClick={() => add("saved")}
            >
              <Bookmark size={14} />
              <span>Save</span>
            </button>
            <button
              className="outline"
              aria-label="Compare city"
              onClick={() => add("compare")}
            >
              <GitCompareArrows size={14} />
              <span>Compare</span>
            </button>
            <button
              className="outline"
              aria-label="Print report"
              onClick={() => window.print()}
            >
              <Printer size={14} />
              <span>Print</span>
            </button>
            <button
              className="outline"
              aria-label="Share workspace"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(location.href);
                  setMsg("Workspace link copied.");
                } catch {
                  setMsg(location.href);
                }
              }}
            >
              <Share2 size={14} />
              <span>Share</span>
            </button>
          </div>{" "}
        </div>
        <section className="overview area-explorer market-overview">
          <div className="overview-top">
            <div>
              <Target size={16} />
              <small>Location overview</small>
              <h2>
                {city.name}, {city.state}
              </h2>
            </div>{" "}
            <p aria-live="polite">
              <strong>
                {observed?.toLocaleString()} {concept?.key.replaceAll("_", " ")}{" "}
                businesses
              </strong>{" "}
              among {total?.toLocaleString()} mapped places
              {area ? " in this area" : " in " + scopeName.toLowerCase()}.
            </p>
          </div>
        </section>
        <div className="market-filters">
          <button
            className="outline"
            aria-label="Toggle controls"
            aria-expanded={filters}
            onClick={() => setFilters(!filters)}
          >
            <SlidersHorizontal size={16} />
          </button>
          {profile && (
            <section
              className="area-explorer market-settings"
              hidden={!filters}
            >
              <label>
                Coverage
                <select
                  aria-label="Coverage"
                  value={scope}
                  onChange={(e) => {
                    changeView({ scope: e.target.value, cell: null });
                  }}
                >
                  <option value="combined">City and outskirts</option>
                  <option value="municipal">City limits</option>
                  <option value="outskirts">Outskirts only</option>
                </select>
              </label>

              <label>
                Business type
                <select
                  aria-label="Business type"
                  value={category}
                  onChange={(e) =>
                    changeView({
                      category: profile.counts[+e.target.value].key,
                    })
                  }
                >
                  {profile.counts.map((c, i) => (
                    <option key={c.key} value={i}>
                      {c.key.replaceAll("_", " ")}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Market area
                <select
                  aria-label="Market area"
                  value={selected ?? ""}
                  onChange={(e) =>
                    select(e.target.value === "" ? null : +e.target.value)
                  }
                >
                  <option value="">{scopeName}</option>
                  {ranked.map((r) => (
                    <option key={r.index} value={r.index}>
                      {label(r.index)}
                    </option>
                  ))}
                </select>
              </label>
            </section>
          )}
          {detailed && (
            <a className="outline study-access" href={studyLink}>
              Open central study area
            </a>
          )}
        </div>
        <section
          className={"national-grid market-grid" + (drawer ? "" : " collapsed")}
        >
          <div className="market-map">
            <NationalMap
              key={city.id + ":" + citySelection}
              streetCenter={streetCenter}
              openBuildings={params.get("view") === "buildings"}
              city={city}
              outline={outline}
              areas={areas}
              selectionVersion={selectionVersion}
              names={topAreas.map(label)}
              topAreas={topAreas}
              sites={areaSites}
              concept={concept?.key ?? "coffee_shop"}
              category={category}
              selected={selected}
              onSelect={select}
            />
          </div>
          <aside className="national-card market-drawer">
            <div className="panel-title">
              <Target size={16} />
              <h2>Ranked market areas</h2>
              <button
                className="iconbtn"
                aria-label="Toggle results"
                aria-expanded={drawer}
                onClick={() => setDrawer(!drawer)}
              >
                {drawer ? (
                  <PanelRightClose size={16} />
                ) : (
                  <PanelRightOpen size={16} />
                )}
              </button>
            </div>
            {drawer && (
              <div className="market-drawer-body">
                {selected !== null &&
                  selectedRank >= 0 &&
                  concept &&
                  area &&
                  profile && (
                    <OpportunityDecision
                      key={
                        city.id + ":" + category + ":" + selected + ":" + scope
                      }
                      city={city.id}
                      category={concept.key}
                      release={profile.release}
                      rank={selectedRank + 1}
                      name={label(selected)}
                      point={[
                        areaSites[selected]?.[0] ?? area[2],
                        areaSites[selected]?.[1] ?? area[3],
                      ]}
                      buildingId={areaSites[selected]?.[3]}
                      market={{
                        observed: area[5 + category],
                        expected: (area[4] * scopeCount) / scopeTotal,
                        places: area[4],
                        scopeCount,
                        scopeTotal,
                      }}
                      onSave={() => add("saved")}
                      onCompare={() => add("compare")}
                      onClose={() => select(null)}
                    />
                  )}

                {profile && (
                  <>
                    <small>
                      {sites
                        ? "Ranked areas with a compatible building"
                        : "Ranked by expected minus observed businesses"}
                    </small>
                    <div className="rankings">
                      {rankedAreas.map((r, i) => (
                        <button
                          key={r.index}
                          className={
                            "rank " +
                            (i === 0 ? "leading " : "") +
                            (selected === r.index ? "picked" : "")
                          }
                          onClick={() => select(r.index)}
                        >
                          <span className="rank-index">{i + 1}</span>
                          <span className="rank-content">
                            <strong>{label(r.index)}</strong>
                            <small>
                              {areas[r.index][5 + category]} observed ·{" "}
                              {(areas[r.index][5 + category] + r.gap).toFixed(
                                1,
                              )}{" "}
                              expected
                            </small>
                          </span>
                        </button>
                      ))}
                    </div>
                    {!rankedAreas.length && (
                      <p>
                        {sites
                          ? "No below-average area has a matched building for this business type."
                          : "No area is below the selected market mix."}
                      </p>
                    )}
                  </>
                )}
                {profile && (
                  <section className="city-market-profile">
                    <MarketCharts
                      city={city.name}
                      category={concept?.key ?? ""}
                      counts={profile.counts}
                      total={profile.total}
                      release={profile.release}
                      comparison={
                        selected !== null && area && scopeTotal > 0
                          ? {
                              area: label(selected),
                              scope: scopeName,
                              observed: area[5 + category],
                              expected: (area[4] * scopeCount) / scopeTotal,
                            }
                          : null
                      }
                    />
                    <details>
                      <summary>How areas are compared</summary>
                      <figure
                        className="evidence-chart"
                        aria-label="Mapped places by coverage"
                      >
                        <figcaption>Mapped places by coverage</figcaption>
                        <Bars
                          rows={[
                            {
                              label: "Inside city limits",
                              value: municipalAreas.reduce(
                                (n, a) => n + a[4],
                                0,
                              ),
                            },
                            {
                              label: "Within 5 km outside",
                              value: fringe.reduce((n, a) => n + a[4], 0),
                            },
                          ]}
                        />
                      </figure>
                      <small>
                        {areas.length.toLocaleString()} occupied grid cells in
                        this selection · 0.025° per cell. Dots mark average
                        mapped locations. Areas rank by expected minus observed
                        count.
                      </small>
                    </details>
                    {discover && (
                      <>
                        <h3>Peer evidence within city limits</h3>
                        {profile.opportunities.length ? (
                          profile.opportunities.map((o) => (
                            <details key={o.key} open>
                              <summary>
                                {o.key.replaceAll("_", " ")} ·{" "}
                                {Math.round(o.gap * 100)}% below peers
                              </summary>
                              <figure
                                className="evidence-chart"
                                aria-label={
                                  o.key.replaceAll("_", " ") +
                                  " peer comparison"
                                }
                              >
                                <figcaption>
                                  Businesses inside city limits
                                </figcaption>
                                <ComparisonBars
                                  observed={o.observed}
                                  expected={o.expected}
                                />
                              </figure>
                              <details>
                                <summary>
                                  {o.peers.length} peer localities
                                </summary>
                                <Bars
                                  rows={o.peers.map((p) => ({
                                    label: p.city + ", " + p.state,
                                    value: p.count,
                                    href: "/discover?city=" + p.id,
                                  }))}
                                />
                              </details>
                            </details>
                          ))
                        ) : (
                          <p>
                            No consistent citywide gap met the evidence
                            threshold for coffee shops or bakeries.
                          </p>
                        )}
                      </>
                    )}
                  </section>
                )}
                {!profile && (
                  <p>
                    A matching 2024 locality boundary is unavailable for this
                    Gazetteer entry.
                  </p>
                )}
                <section className="county-comparison">
                  <h3>County market comparison</h3>
                  <small>
                    {market.county?.name ?? "County unassigned"} · 2023 County
                    Business Patterns
                  </small>
                  <div className="county-total">
                    <strong>
                      {market.county?.total?.toLocaleString() ?? "Unreported"}
                    </strong>{" "}
                    employer establishments
                  </div>
                  {market.industries.map((i) => (
                    <figure
                      className="evidence-chart"
                      aria-label={i.name}
                      key={i.name}
                    >
                      <figcaption>{i.name}</figcaption>
                      <ComparisonBars
                        localLabel="Local"
                        observed={i.observed}
                        expected={i.expected}
                        maximum={Math.max(
                          0,
                          ...market.industries.flatMap((group) => [
                            group.observed ?? 0,
                            group.expected ?? 0,
                          ]),
                        )}
                      />
                      <small>{i.peers} comparable counties</small>
                    </figure>
                  ))}
                  {!market.industries.length && (
                    <p>Industry comparison unavailable for this county.</p>
                  )}
                </section>
                <details>
                  <summary>Coverage and sources</summary>
                  <p>
                    County figures use the county containing the city reference
                    point. Expected counts apply the median industry share from
                    similarly sized counties. A city can span multiple counties.
                  </p>
                  <a href="https://www.census.gov/programs-surveys/cbp.html">
                    County Business Patterns
                  </a>{" "}
                  ·{" "}
                  <a href="https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.html">
                    Census Gazetteer
                  </a>
                </details>
              </div>
            )}
          </aside>
        </section>
        {simulator && (
          <Dialog title="Market Simulator" onClose={() => openSimulator(false)}>
            <h3>
              {city.name} · {area ? "Selected market area" : scopeName}
            </h3>
            {observed === undefined ? (
              <p>Mapped business counts are unavailable for this locality.</p>
            ) : (
              <>
                <p>
                  Model an opening or closure using the observed count of{" "}
                  {concept?.key.replaceAll("_", " ")} businesses. Select a
                  different area or business type in Explore.
                </p>
                <label>
                  Net businesses added (negative for closures)
                  <input
                    type="number"
                    step="1"
                    min={-observed}
                    value={Number.isFinite(change) ? change : ""}
                    onChange={(e) => setChange(e.target.valueAsNumber)}
                  />
                </label>
                <div aria-live="polite">
                  {validChange ? (
                    <figure
                      className="evidence-chart"
                      aria-label="Simulated business count"
                    >
                      <figcaption>Business count after the change</figcaption>
                      <Bars
                        rows={[
                          { label: "Observed", value: observed },
                          {
                            label: "Simulated",
                            value: observed + change,
                            tone: "selected",
                          },
                        ]}
                      />
                    </figure>
                  ) : (
                    <p>
                      Enter a whole number that leaves at least zero businesses.
                    </p>
                  )}
                </div>
              </>
            )}
            {detailed && (
              <a href={studyLink}>Open detailed central study area</a>
            )}
          </Dialog>
        )}
        {msg && <p role="status">{msg}</p>}
        {panel && (
          <Dialog
            title={
              panel === "about"
                ? "About the data"
                : panel === "saved"
                  ? "Saved cities"
                  : "Compare cities"
            }
            onClose={() => setPanel("")}
          >
            {panel === "about" ? (
              <p>
                City and state selection uses Census places and county
                subdivisions. Location detection checks mapped place boundaries
                and asks you to confirm nearby matches.
              </p>
            ) : (panel === "saved" ? saved : compared).length ? (
              (panel === "saved" ? saved : compared).map((e) => (
                <p key={e.query ?? e.id}>
                  <a href={page + "?" + (e.query ?? "city=" + e.id)}>
                    {e.name}
                  </a>{" "}
                  · {e.county} · {e.total?.toLocaleString() ?? "Unknown"}{" "}
                  employer establishments
                  {e.mapped !== undefined && (
                    <small>
                      {" "}
                      · {e.scope} · {e.mapped.toLocaleString()} mapped places ·{" "}
                      {e.observed} {e.business} businesses
                    </small>
                  )}
                </p>
              ))
            ) : (
              <p>Add a city to see it here.</p>
            )}
          </Dialog>
        )}
      </main>
    </>
  );
}
