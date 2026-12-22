import type { countyMarket } from "@/lib/us-cities";
import { ComparisonBars } from "./MarketCharts";

export default function CountyComparison({ market }: { market: ReturnType<typeof countyMarket> }) {
  return (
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
  );
}
