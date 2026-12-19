import ReportMap from "./ReportMap";
import { factors, type Result, type DatasetMetadata } from "@/lib/model";
import { normalize, interpretation } from "@/lib/scoring";
import { limitation, strength } from "@/lib/report";
export default function PrintReport({
  results,
  category,
  radius,
  weights,
  meta,
  date,
}: {
  results: Result[];
  category: string;
  radius: number;
  weights: number[];
  meta: DatasetMetadata;
  date: string;
}) {
  return (
    <article className="print-report">
      <h1>GeoJeo location analysis</h1>
      <p>
        {category} · {meta.city} · {radius} mi radius
      </p>
      <p>
        Prepared {date.slice(0, 10)} · Overture release {meta.release} ·
        Extracted {meta.extracted}
      </p>
      <ReportMap
        points={results.map((r) => ({ point: r.point, role: "Site" }))}
      />
      {results.length > 1 && (
        <section>
          <h2>Candidate comparison</h2>
          <table>
            <thead>
              <tr>
                <th>Location</th>
                <th>Score</th>
                <th>Competitors</th>
                <th>Complementary places</th>
                <th>Establishments</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r) => (
                <tr key={r.id}>
                  <td>{r.name}</td>
                  <td>{r.score ?? "—"}</td>
                  <td>{r.metrics.competitors}</td>
                  <td>{r.metrics.partners}</td>
                  <td>{r.metrics.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {results.map((r) => (
        <section key={r.id}>
          <h2>{r.name}</h2>
          <p>
            {r.point[1].toFixed(5)}, {r.point[0].toFixed(5)} · {r.quality}
          </p>
          <h3>
            {r.score ?? "Unavailable"} / 100 · {interpretation(r.score)}
          </h3>
          <p>{strength(r)}</p>
          <table>
            <thead>
              <tr>
                <th>Indicator</th>
                <th>Percentile score</th>
                <th>Effective weight</th>
              </tr>
            </thead>
            <tbody>
              {factors.map((f, i) => (
                <tr key={f}>
                  <td>{f}</td>
                  <td>{r.components[i] ?? "Unavailable"}</td>
                  <td>
                    {(100 * normalize(weights, r.components)[i]).toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            {r.metrics.competitors} mapped competitors and {r.metrics.partners}{" "}
            complementary places across {r.metrics.partnerDiversity}{" "}
            complementary categories.{" "}
            {r.metrics.nearest === null
              ? "No competitor appears within the radius."
              : "Nearest competitor is " +
                (r.metrics.nearest / 1.609344).toFixed(2) +
                " mi away by straight-line distance."}
          </p>
          <p>
            {r.metrics.raw[3] === null
              ? "Building data unavailable."
              : r.metrics.buildings.toLocaleString("en-US") +
                " mapped buildings with approximately " +
                (100 * r.metrics.coverage).toFixed(1) +
                "% footprint coverage."}{" "}
            {r.metrics.raw[4] === null
              ? "Road data unavailable."
              : r.metrics.roadDensity.toFixed(1) + " km of road per km²."}
          </p>
        </section>
      ))}
      <h2>Methodology and limitations</h2>
      <p>
        Scores use percentile ranks against eligible resolution 8 H3 centers.
        Each component contributes its score multiplied by its normalized
        weight. Infrastructure estimates use resolution 10 bins. Weights are
        redistributed across available components when at least three can be
        calculated. {limitation}
      </p>
      <p>
        © Overture Maps Foundation and its source contributors. © OpenStreetMap
        contributors.{" "}
        {meta.city === "Austin" &&
          "Neighborhood planning areas from the City of Austin."}
        Source licenses at docs.overturemaps.org/attribution/.
      </p>
    </article>
  );
}
