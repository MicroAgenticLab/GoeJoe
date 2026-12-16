"use client";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import {
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  ResponsiveContainer,
  PolarRadiusAxis,
} from "recharts";
import { factors, type Result } from "@/lib/model";
import { normalize } from "@/lib/scoring";
export default function Comparison({
  rows,
  onRemove,
  onSwap,
  weights,
}: {
  rows: Result[];
  onRemove: (i: number) => void;
  onSwap: (a: number, b: number) => void;
  weights: number[];
}) {
  if (!rows.length)
    return (
      <div className="empty">
        <h3>No locations to compare</h3>
        <p>Add up to three locations using Compare in the location overview.</p>
      </div>
    );
  const metrics: [string, (r: Result) => number | null, boolean][] = [
    ["Opportunity score", (r) => r.score, true],
    ["Competition gap", (r) => r.components[0], true],
    ["Competitors", (r) => r.metrics.competitors, false],
    [
      "Nearest competitor (mi)",
      (r) => (r.metrics.nearest === null ? null : r.metrics.nearest / 1.609344),
      true,
    ],
    ["Complementary score", (r) => r.components[1], true],
    ["Complementary places", (r) => r.metrics.partners, true],
    ["Mapped establishments", (r) => r.metrics.total, true],
    [
      "Buildings / km²",
      (r) => (r.metrics.raw[3] === null ? null : r.metrics.buildingDensity),
      true,
    ],
    ["Infrastructure score", (r) => r.components[4], true],
  ];
  const best = [...rows]
    .filter((r) => r.score !== null)
    .sort((a, b) => b.score! - a.score!);
  let insight = "";
  if (best.length >= 2) {
    const [a, b] = best;
    const w = normalize(weights, a.components);
    const delta = a.components.map(
      (v, i) => ((v ?? 0) - (b.components[i] ?? 0)) * w[i],
    );
    const i = delta.indexOf(Math.max(...delta));
    insight =
      a.score === b.score
        ? "These locations have the same rounded opportunity score."
        : a.name +
          " leads " +
          b.name +
          " by " +
          (a.score! - b.score!) +
          " points. Its largest weighted advantage comes from " +
          factors[i].toLowerCase() +
          " (" +
          a.components[i] +
          " vs " +
          b.components[i] +
          ").";
  }
  return (
    <>
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>Indicator</th>
              {rows.map((r, i) => (
                <th key={r.id}>
                  {r.name}
                  <div className="actions">
                    <button
                      aria-label={"Move " + r.name + " left"}
                      disabled={!i}
                      onClick={() => onSwap(i, i - 1)}
                    >
                      <ArrowLeft size={14} />
                    </button>
                    <button
                      aria-label={"Move " + r.name + " right"}
                      disabled={i === rows.length - 1}
                      onClick={() => onSwap(i, i + 1)}
                    >
                      <ArrowRight size={14} />
                    </button>
                    <button
                      aria-label={"Remove " + r.name}
                      onClick={() => onRemove(i)}
                    >
                      <X size={14} />
                    </button>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {metrics.map(([label, fn, higher]) => {
              const vals = rows.map(fn),
                nums = vals.filter((v) => v !== null);
              const best = (higher ? Math.max : Math.min)(...nums);
              return (
                <tr key={label}>
                  <td>{label}</td>
                  {vals.map((n, i) => (
                    <td key={i} className={n === best ? "winner" : ""}>
                      {n === null
                        ? "—"
                        : n.toLocaleString("en-US", {
                            maximumFractionDigits: 2,
                          })}
                    </td>
                  ))}
                </tr>
              );
            })}
            <tr>
              <td>Coverage</td>
              {rows.map((r) => (
                <td key={r.id}>{r.quality}</td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      {rows.length >= 2 && (
        <>
          <p>{insight}</p>
          <ResponsiveContainer width="100%" height={250}>
            <RadarChart
              data={factors.map((name, i) =>
                Object.fromEntries([
                  ["factor", name],
                  ...rows.map((r, j) => ["s" + j, r.components[i]]),
                ]),
              )}
            >
              <PolarGrid />
              <PolarAngleAxis dataKey="factor" tick={{ fontSize: 10 }} />
              <PolarRadiusAxis domain={[0, 100]} tick={false} />
              {rows.map((r, i) => (
                <Radar
                  key={r.id}
                  dataKey={"s" + i}
                  stroke={["#157958", "#4b80a9", "#a47544"][i]}
                  fill={["#157958", "#4b80a9", "#a47544"][i]}
                  fillOpacity={0.12}
                />
              ))}
            </RadarChart>
          </ResponsiveContainer>
        </>
      )}
    </>
  );
}
