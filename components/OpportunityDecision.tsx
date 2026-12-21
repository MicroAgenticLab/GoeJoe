"use client";
import { useEffect, useState, useRef } from "react";
import { Bars, ComparisonBars } from "./MarketCharts";
import { benchmark } from "@/lib/discovery/finance";
import { downloadReport } from "@/lib/report";
import type { XY, Result } from "@/lib/model";
import { factors } from "@/lib/model";
type Evidence = {
  name: string | null;
  address: string | null;
  competitors: [string | null, number][];
};
type Props = {
  city: string;
  category: string;
  name: string;
  point: XY;
  buildingId?: string;
  release: string;
  rank: number;
  market?: {
    observed: number;
    expected: number;
    places: number;
    scopeCount: number;
    scopeTotal: number;
  };
  result?: Result;
  weights?: number[];
  onSave: () => void;
  onCompare: () => void;
  onClose: () => void;
};
export default function OpportunityDecision(p: Props) {
  const host = useRef<HTMLElement>(null);
  const longitude = p.point[0],
    latitude = p.point[1];
  useEffect(() => {
    host.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, []);
  const [evidence, setEvidence] = useState<Evidence | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const ctl = new AbortController();
    fetch(
      "/api/opportunity?" +
        new URLSearchParams({
          city: p.city,
          category: p.category,
          ...(p.buildingId
            ? { building: p.buildingId }
            : { point: longitude + "," + latitude }),
        }),
      { signal: ctl.signal },
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!ctl.signal.aborted) setEvidence(data);
      })
      .catch(() => {})
      .finally(() => {
        if (!ctl.signal.aborted) setLoading(false);
      });
    return () => ctl.abort();
  }, [p.city, p.category, p.buildingId, longitude, latitude]);
  const m = p.market;
  const estimate =
    p.category === "coffee_shop" || p.category === "bakery"
      ? benchmark(p.category, "independent", "small", "lease")
      : null;
  const money = (n: number) => "$" + n.toLocaleString("en-US");
  const rows: [string, string][] = [
    ["Location", evidence?.name || p.name],
    [
      "Address",
      evidence?.address
        ? evidence.address + " (mapped occupant address)"
        : "Address unverified",
    ],
    ["Coordinates", p.point[1].toFixed(5) + ", " + p.point[0].toFixed(5)],
    [
      "Why this opportunity",
      m
        ? `This area has ${m.observed} mapped ${p.category.replaceAll("_", " ")} businesses. An area of this size with the same business mix as the selected coverage would have about ${m.expected.toFixed(1)}.`
        : "This building ranks among the strongest eligible locations under your selected radius and factor weights.",
    ],
    [
      "Score breakdown",
      m
        ? `Market gap = ${m.expected.toFixed(1)} expected − ${m.observed} observed = ${(m.expected - m.observed).toFixed(1)} businesses. Expected uses ${m.places.toLocaleString()} mapped places here × ${m.scopeCount.toLocaleString()} / ${m.scopeTotal.toLocaleString()} across the selected coverage.`
        : `${p.result?.score ?? "Unavailable"} / 100. ` +
          factors
            .map(
              (f, i) =>
                `${f}: ${p.result?.components[i] ?? "unavailable"} (${p.weights?.[i] ?? 0}% assigned)`,
            )
            .join(" · "),
    ],
    [
      "Nearby competitors",
      loading
        ? "Loading mapped competitors…"
        : evidence
          ? evidence.competitors.length
            ? (p.buildingId
                ? "Overture examples within 1 km: "
                : "OpenStreetMap examples within 500 m in the local tile: ") +
              evidence.competitors
                .map(
                  ([n, d]) =>
                    (n || "Unnamed mapped competitor") + " · " + d + " m",
                )
                .join("; ")
            : p.buildingId
              ? "No category match within 1 km in the regional extract."
              : "No named category match within 500 m in the local map tile."
          : "Individual competitor locations are unavailable for this selection.",
    ],
    [
      "Estimated startup costs",
      estimate
        ? `${money(estimate.low)}–${money(estimate.high)} · ${estimate.name}. ${estimate.scope}. ${estimate.date}. Site-specific costs are unverified.`
        : "No sourced benchmark for this business type.",
    ],
    [
      "Building suitability",
      p.buildingId
        ? "A mapped occupant supports a compatible use. Vacancy, permitted use, unit size and lease terms require verification."
        : "Area-level opportunity. A suitable building has yet to be verified.",
    ],
    [
      "Confidence and risks",
      p.buildingId
        ? "Limited site confidence. Mapped use supports a site visit. Records can miss openings or closures, and customer demand has not been measured."
        : "Limited to area-level evidence. Business counts can be incomplete. A market gap alone does not prove customer demand.",
    ],
  ];
  return (
    <section
      ref={host}
      className="opportunity-decision"
      aria-label="Opportunity decision"
    >
      <div className="panel-title">
        <strong>Opportunity {p.rank}</strong>
        <button
          className="outline"
          aria-label="Close opportunity details"
          onClick={p.onClose}
        >
          Close
        </button>
      </div>
      <h3>{rows[0][1]}</h3>
      <dl>
        {rows.slice(1).map(([label, text]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {label === "Score breakdown" ? (
                m ? (
                  <>
                    <ComparisonBars
                      observed={m.observed}
                      expected={m.expected}
                    />
                    <strong>
                      Market gap · {(m.expected - m.observed).toFixed(1)}{" "}
                      businesses
                    </strong>
                    <details>
                      <summary>Calculation</summary>
                      {text}
                    </details>
                  </>
                ) : (
                  <>
                    <strong>{p.result?.score ?? "Unavailable"} / 100</strong>
                    <Bars
                      maximum={100}
                      rows={factors.map((label, i) => ({
                        label:
                          label + " (" + (p.weights?.[i] ?? 0) + "% weight)",
                        value: p.result?.components[i] ?? null,
                      }))}
                    />
                  </>
                )
              ) : (
                text
              )}{" "}
              {label === "Estimated startup costs" && estimate && (
                <a href={estimate.source} target="_blank" rel="noreferrer">
                  Benchmark source
                </a>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <small>Overture {p.release}</small>
      <div className="actions">
        <button className="outline" onClick={p.onSave}>
          Save
        </button>
        <button className="outline" onClick={p.onCompare}>
          Compare
        </button>
        <button
          className="outline"
          disabled={loading}
          onClick={() =>
            downloadReport([
              ["Opportunity", p.rank],
              ["City", p.city],
              ["Category", p.category],
              ...rows,
              ["Building ID", p.buildingId ?? "Unverified"],
              ["Overture release", p.release],
              ["Cost source", estimate?.source ?? "Unavailable"],
            ])
          }
        >
          Export report
        </button>
      </div>
    </section>
  );
}
