"use client";
import {
  BarChart3,
  Building2,
  Store,
  Network,
  Target,
  Route,
  Info,
  ArrowUpRight,
  Bookmark,
  GitCompareArrows,
  MapPin,
} from "lucide-react";
import { type Result, type Payload, factors, pretty } from "@/lib/model";
import { interpretation, normalize } from "@/lib/scoring";
import { useState } from "react";
const num = (v: number) =>
  v.toLocaleString("en-US", { maximumFractionDigits: 1 });
export function Summary({
  r,
  radius,
  onDetail,
  onSave,
  onCompare,
  busy,
}: {
  busy: boolean;
  r: Result;
  radius: number;
  onDetail: () => void;
  onSave: () => void;
  onCompare: () => void;
}) {
  return (
    <section className="summary">
      <div className="sectionline">
        <div>
          <div className="miniheading">
            <span className="line" /> LOCATION OVERVIEW
          </div>
          <h2>
            {r.name} <span className="within">Within {radius} mi</span>
          </h2>
        </div>
        <div className="actions">
          <button className="outline" disabled={busy} onClick={onSave}>
            <Bookmark size={15} /> Save
          </button>
          <button className="outline" disabled={busy} onClick={onCompare}>
            <GitCompareArrows size={16} /> Compare
          </button>
          <button className="outline" disabled={busy} onClick={onDetail}>
            View analysis <ArrowUpRight size={15} />
          </button>
        </div>
      </div>
      <div className="metrics">
        {[
          {
            icon: Target,
            label: "Opportunity score",
            val: r.score ?? "—",
            sub: interpretation(r.score),
            color: "green",
          },
          {
            icon: Store,
            label: "Nearby competitors",
            val: num(r.metrics.competitors),
            sub:
              r.metrics.nearest === null
                ? "None in radius"
                : (r.metrics.nearest / 1.609344).toFixed(2) + " mi to nearest",
            color: "orange",
          },
          {
            icon: Network,
            label: "Complementary places",
            val: num(r.metrics.partners),
            sub: num(r.metrics.partnerDiversity) + " distinct categories",
            color: "blue",
          },
          {
            icon: Building2,
            label: "Mapped establishments",
            val: num(r.metrics.total),
            sub: num(r.metrics.density) + " per km²",
            color: "violet",
          },
        ].map(({ icon: Icon, label, val, sub, color }) => (
          <div className="metric" key={label}>
            <div className={"metricicon " + color}>
              <Icon size={19} />
            </div>
            <div>
              <span>{label}</span>
              <strong>
                {val}
                {label === "Opportunity score" && <small> / 100</small>}
              </strong>
              <small>{sub}</small>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
export function Details({
  r,
  nearby,
  weights,
  onBusiness,
}: {
  r: Result;
  nearby: Payload["nearby"];
  weights: number[];
  onBusiness: (id: string) => void;
}) {
  const [filter, setFilter] = useState("Competitor");
  const m = r.metrics,
    w = normalize(weights, r.components);
  return (
    <>
      <div className="detailbanner">
        <div>
          <div className="miniheading">OPPORTUNITY SCORE</div>
          <h2>{r.name}</h2>
          <small>
            <MapPin size={13} /> {r.point[1].toFixed(5)},{" "}
            {r.point[0].toFixed(5)}
          </small>
        </div>
        <b>
          {r.score ?? "—"}
          <small>/100</small>
        </b>
      </div>
      <h3>Score breakdown</h3>
      <p className="muted">
        Each bar shows the percentile against eligible Central Austin cells
        using the same radius and business type.
      </p>
      {factors.map((f, i) => (
        <div className="factor" key={f}>
          <div>
            <span>{f}</span>
            <small>{Math.round(w[i] * 100)}% weight</small>
            <b>{r.components[i] ?? "—"}</b>
          </div>
          <div className="track">
            <i style={{ width: (r.components[i] ?? 0) + "%" }} />
          </div>
        </div>
      ))}
      <p className="notice">
        <Info size={16} />
        {r.quality}. {interpretation(r.score)}. Low competition alone does not
        establish demand.
      </p>
      <h3>
        <Route size={17} /> Geographic indicators
      </h3>
      <dl className="facts">
        {Object.entries({
          "Places with a category":
            m.classifiedShare === null
              ? "Unavailable"
              : num(100 * m.classifiedShare) + "%",
          "Places with confidence data":
            m.confidenceShare === null
              ? "Unavailable"
              : num(m.confidenceShare * 100) + "%",
          "Nearest commercial cluster center":
            m.commercialClusterDistance === null
              ? "None in radius"
              : num(m.commercialClusterDistance * 1000) + " m",
          "Highest commercial cell share":
            num(m.commercialConcentration * 100) + "%",
          "Mapped buildings":
            m.raw[3] === null ? "Unavailable" : num(m.buildings),
          "Buildings per km²":
            m.raw[3] === null ? "Unavailable" : num(m.buildingDensity),
          "Approx. footprint coverage":
            m.raw[3] === null ? "Unavailable" : num(m.coverage * 100) + "%",
          "Road network":
            m.raw[4] === null ? "Unavailable" : num(m.roadDensity) + " km/km²",
          "Nearest major road":
            m.raw[4] === null
              ? "Unavailable"
              : m.majorDistance === null
                ? "None in radius"
                : (m.roadName ?? "Unnamed road") +
                  " · " +
                  num(m.majorDistance * 1000) +
                  " m",
          "Mapped transport / parking places": m.facilities,
          "Competitor clusters (3+ in H3 cell)": m.clusterCount,
          "Competitors by quadrant (SW / SE / NW / NE)":
            m.quadrants.join(" / "),
          "Complementary places per km²": num(m.partnerDensity),
          "Nearest complementary place":
            m.partnerNearest === null
              ? "None in radius"
              : num(m.partnerNearest * 1000) + " m",
        }).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <h3>
        <BarChart3 size={17} /> Nearby businesses
      </h3>
      <div className="tabs">
        {["Competitor", "Complementary"].map((v) => (
          <button
            className={filter === v ? "on" : ""}
            key={v}
            onClick={() => setFilter(v)}
          >
            {v === "Competitor" ? "Competitors" : "Complementary"}
          </button>
        ))}
      </div>
      {nearby
        .filter((p) => p.role === filter)
        .map(({ place, distance }) => (
          <button
            className="listrow"
            key={place.id}
            onClick={() => onBusiness(place.id)}
          >
            <span>
              {place.name ?? "Unnamed place"}
              <small>{pretty(place.category)}</small>
            </span>
            <small>{(distance / 1.609344).toFixed(2)} mi ↗</small>
          </button>
        ))}
      {!nearby.some((p) => p.role === filter) && (
        <p>No matching businesses in the displayed nearby results.</p>
      )}
      <small className="muted">
        Straight-line distances. Showing up to 50 nearest matches per group.
      </small>
    </>
  );
}
