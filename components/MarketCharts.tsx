"use client";

import { useState } from "react";

type Row = {
  label: string;
  value: number | null;
  formatted?: string;
  href?: string;
  tone?: "expected" | "selected";
};

export function Bars({
  rows,
  maximum = Math.max(0, ...rows.map((r) => r.value ?? 0)),
}: {
  rows: Row[];
  maximum?: number;
}) {
  return (
    <ul className="market-bars">
      {rows.map((row) => (
        <li key={row.label} data-tone={row.tone}>
          <div>
            <span>
              {row.href ? <a href={row.href}>{row.label}</a> : row.label}
            </span>
            <strong>
              {row.formatted ?? row.value?.toLocaleString() ?? "Unreported"}
            </strong>
          </div>
          {row.value !== null && (
            <div className="market-bar-track" aria-hidden="true">
              <i
                style={{
                  width: (maximum > 0 ? (row.value / maximum) * 100 : 0) + "%",
                }}
              />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

export function ComparisonBars({
  observed,
  expected,
  maximum,
  localLabel = "Observed",
}: {
  observed: number | null;
  expected: number | null;
  maximum?: number;
  localLabel?: string;
}) {
  return (
    <Bars
      maximum={maximum}
      rows={[
        { label: localLabel, value: observed },
        {
          label: "Expected",
          value: expected,
          formatted:
            expected?.toLocaleString(undefined, {
              minimumFractionDigits: 1,
              maximumFractionDigits: 1,
            }) ?? "Insufficient data",
          tone: "expected",
        },
      ]}
    />
  );
}

export default function MarketCharts({
  city,
  category,
  counts,
  total,
  release,
  comparison,
}: {
  city: string;
  category: string;
  counts: { key: string; count: number }[];
  total: number;
  release: string;
  comparison: {
    area: string;
    scope: string;
    observed: number;
    expected: number;
  } | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const sorted = [...counts].sort(
    (a, b) => b.count - a.count || a.key.localeCompare(b.key),
  );
  const visible = expanded ? sorted : sorted.slice(0, 5);
  const business = category.replaceAll("_", " ");
  return (
    <div className="market-charts">
      {comparison && (
        <figure aria-label="Observed and expected businesses">
          <figcaption>
            <h3>Observed vs. expected</h3>
            <span>
              {business} · {comparison.area}
            </span>
          </figcaption>
          <ComparisonBars
            observed={comparison.observed}
            expected={comparison.expected}
          />
          <small>
            Observed counts mapped businesses. Expected applies the business mix
            for {comparison.scope.toLowerCase()} to this area. A shortfall
            suggests a market gap. Demand still needs verification.
          </small>
        </figure>
      )}
      <figure aria-label="Business counts inside city limits">
        <figcaption>
          <h3>Businesses by category</h3>
          <span>{city} · City limits</span>
        </figcaption>
        <Bars
          maximum={sorted[0]?.count ?? 0}
          rows={visible.map((c) => ({
            label: c.key.replaceAll("_", " "),
            value: c.count,
            formatted: c.count.toLocaleString(),
            tone: c.key === category ? "selected" : undefined,
          }))}
        />
        {sorted.length > 5 && (
          <button
            className="outline"
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded
              ? "Show top 5 categories"
              : `Show all ${sorted.length} categories`}
          </button>
        )}
        <small>
          {total.toLocaleString()} mapped places inside city limits · Overture{" "}
          {release}
        </small>
      </figure>
    </div>
  );
}
