"use client";
import { useState } from "react";
import type { Discovery } from "@/lib/discovery/market";
import DiscoveryMap, { type City } from "./DiscoveryMap";
import { Dialog } from "../Dialog";
export default function Twins({
  result,
  op,
  cities,
  city,
}: {
  result: Discovery;
  op: Discovery["opportunities"][number];
  cities: City[];
  city: City;
}) {
  const [open, setOpen] = useState(false),
    [index, select] = useState(0);
  const peer = op.peers[index] ?? op.peers[0],
    other = cities.find((c) => c.id === peer.city)!;
  const items = [
    {
      label: "Study area",
      city,
      area: result.area,
      stats: result.target,
      count: op.observed,
    },
    {
      label: "Peer area",
      city: other,
      area: { point: peer.point, radius: peer.radius },
      stats: peer,
      count: peer.count,
    },
  ];
  return (
    <>
      <button className="outline" onClick={() => setOpen(true)}>
        Inspect peer maps
      </button>
      {open && (
        <Dialog wide title="Neighborhood Twins" onClose={() => setOpen(false)}>
          <label>
            Peer market{" "}
            <select value={index} onChange={(e) => select(+e.target.value)}>
              {op.peers.map((p, i) => (
                <option key={p.point.join()} value={i}>
                  {i + 1}. {cities.find((c) => c.id === p.city)?.name} ·{" "}
                  {Math.round(p.score * 100)}% similarity
                </option>
              ))}
            </select>
          </label>
          <div className="twin-grid">
            {items.map((v) => (
              <section key={v.label}>
                <h3>
                  {v.label} · {v.city.name}
                </h3>
                <DiscoveryMap
                  key={v.city.id}
                  compact
                  city={v.city}
                  area={v.area}
                  result={null}
                  building=""
                  onBuilding={() => {}}
                  onArea={() => {}}
                />
                <p>
                  {v.area.point.map((n) => n.toFixed(4)).join(", ")} ·{" "}
                  {v.stats.km2.toFixed(2)} km²
                </p>
                <p>
                  <strong>{v.count}</strong> mapped {op.label.toLowerCase()}{" "}
                  businesses among {v.stats.total} places ·{" "}
                  {Math.round(v.stats.classified * 100)}% classified
                </p>
                <p>
                  {v.stats.geography
                    ? Math.round(v.stats.geography[0]) +
                      " buildings/km² · " +
                      v.stats.geography[2].toFixed(1) +
                      " road km/km²"
                    : "Infrastructure unavailable"}
                </p>
                <details>
                  <summary>Business mix</summary>
                  {Object.entries(v.stats.sectors)
                    .filter(([, n]) => n > 0)
                    .sort((a, b) => b[1] - a[1])
                    .map(([sector, n]) => (
                      <div className="dna-stat" key={sector}>
                        {sector.replaceAll("_", " ")} <b>{n}</b>
                      </div>
                    ))}
                </details>
              </section>
            ))}
          </div>
          <p>
            At the study area’s background business count, this peer implies{" "}
            {peer.normalized.toFixed(1)} {op.label.toLowerCase()} businesses.
            The median across {op.peers.length} peers is{" "}
            {op.expected.toFixed(1)}.
          </p>
        </Dialog>
      )}
    </>
  );
}
