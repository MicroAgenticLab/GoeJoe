"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Compass, Bookmark, Fingerprint } from "lucide-react";
import WorkspaceHeader, { useWorkspaceTheme } from "./WorkspaceHeader";
import NationalMap from "./NationalMap";
import USCityPicker from "./USCityPicker";
import type { USCity, countyMarket, cityMarket } from "@/lib/us-cities";
type Market = ReturnType<typeof countyMarket>;
type Entry = { id: string; name: string; county: string; total: number | null };
export default function NationalWorkspace({
  city,
  profile,
  market,
  discover,
}: {
  city: USCity;
  profile: ReturnType<typeof cityMarket>;
  market: Market;
  discover: boolean;
}) {
  const router = useRouter(),
    { dark, toggleTheme } = useWorkspaceTheme(),
    [panel, setPanel] = useState(""),
    [saved, setSaved] = useState<Entry[]>([]),
    [compared, setCompared] = useState<Entry[]>([]),
    [msg, setMsg] = useState("");
  const page = discover ? "/discover" : "/";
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
      name: city.name + ", " + city.state,
      county: market.county?.name ?? "",
      total: market.county?.total ?? null,
    };
    const next = [entry, ...before.filter((e) => e.id !== city.id)].slice(
      0,
      key === "saved" ? 50 : 4,
    );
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
          scenario={{city:city.id}}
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
              (k === "discover" ? "/discover" : "/") + "?city=" + city.id,
            );
          } else setPanel(k);
        }}
      />
      <main className="national-workspace">
        <div className="station-toolbar">
          <div className="toolbar-title">
            {discover ? <Fingerprint size={18} /> : <Compass size={18} />}
            <h1>{discover ? "Discover opportunities" : "Location explorer"}</h1>
            <USCityPicker
              label={city.name + ", " + city.state}
              onSelect={(id) => router.push(page + "?city=" + id)}
            />
          </div>
        </div>
        <section className="national-grid">
          <NationalMap city={city} />
          <aside className="national-card">
            <h2>
              {city.name}, {city.state}
            </h2>
            <p>
              {city.stateName} · {city.kind}
            </p>
            {profile && (
              <section className="city-market-profile">
                <h3>City market profile</h3>
                <p>
                  {profile.total.toLocaleString()} mapped places inside the
                  locality boundary · Overture {profile.release}
                </p>
                <details open={!discover}>
                  <summary>Business counts</summary>
                  <div className="city-counts">
                    {profile.counts.map((c) => (
                      <div key={c.key}>
                        <span>{c.key.replaceAll("_", " ")}</span>
                        <b>{c.count.toLocaleString()}</b>
                      </div>
                    ))}
                  </div>
                </details>
                {discover && (
                  <>
                    <h3>Citywide opportunity evidence</h3>
                    {profile.opportunities.length ? (
                      profile.opportunities.map((o) => (
                        <details key={o.key} open>
                          <summary>
                            {o.key.replaceAll("_", " ")} ·{" "}
                            {Math.round(o.gap * 100)}% below peers
                          </summary>
                          <p>
                            {o.observed} observed within the boundary,{" "}
                            {o.expected.toFixed(1)} expected from{" "}
                            {o.peers.length} peer localities.
                          </p>
                          {o.peers.map((p) => (
                            <p key={p.id}>
                              <a href={"/discover?city=" + p.id}>
                                {p.city}, {p.state}
                              </a>{" "}
                              · {p.count} observed
                            </p>
                          ))}
                        </details>
                      ))
                    ) : (
                      <p>
                        No consistent citywide gap met the evidence threshold
                        for coffee shops or bakeries.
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
            <h3>County market comparison</h3>
            <p>
              {market.county?.name ?? "County unassigned"} · 2023 County
              Business Patterns
            </p>
            <p>
              {market.county?.total?.toLocaleString() ?? "Unreported"} employer
              establishments. Figures describe the county containing the city
              reference point. Cities can span several counties.
            </p>
            {market.industries.map((i) => (
              <div key={i.name}>
                <b>{i.name}</b>
                <p>
                  {i.observed ?? "Unreported"} local ·{" "}
                  {i.expected?.toFixed(1) ?? "Insufficient data"} expected
                  across {i.peers} comparable counties.
                </p>
              </div>
            ))}
            <details>
              <summary>Coverage and sources</summary>
              <p>
                Peer counties have similar employer establishment totals.
                Expected counts scale the median reported industry share to this
                county. Missing counts stay unknown. Detailed neighborhood and
                building screening is available in Austin, Round Rock and
                Georgetown.
              </p>
              <a href="https://www.census.gov/programs-surveys/cbp.html">
                County Business Patterns
              </a>{" "}
              ·{" "}
              <a href="https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.html">
                Census Gazetteer
              </a>
            </details>
            <div className="actions">
              <button className="outline" onClick={() => add("saved")}>
                <Bookmark size={14} />
                Save city
              </button>
              <button className="outline" onClick={() => add("compare")}>
                Compare city
              </button>
              <button className="outline" onClick={() => window.print()}>
                Print
              </button>
            </div>
          </aside>
        </section>
        {msg && <p role="status">{msg}</p>}
        {panel && (
          <section className="national-card" aria-label={panel}>
            <div className="station-toolbar">
              <h2>
                {panel === "about"
                  ? "About the data"
                  : panel === "saved"
                    ? "Saved cities"
                    : "Compare cities"}
              </h2>
              <button className="outline" onClick={() => setPanel("")}>
                Close
              </button>
            </div>
            {panel === "about" ? (
              <p>
                City and state selection uses Census places and county
                subdivisions. Location detection checks mapped place boundaries
                and asks you to confirm nearby matches.
              </p>
            ) : (panel === "saved" ? saved : compared).length ? (
              (panel === "saved" ? saved : compared).map((e) => (
                <p key={e.id}>
                  <a href={page + "?city=" + e.id}>{e.name}</a> · {e.county} ·{" "}
                  {e.total?.toLocaleString() ?? "Unknown"} employer
                  establishments
                </p>
              ))
            ) : (
              <p>Add a city to see it here.</p>
            )}
          </section>
        )}
      </main>
    </>
  );
}
