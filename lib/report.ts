import { type Result, type DatasetMetadata, factors } from "./model";
import { normalize, interpretation } from "./scoring";
export const limitation =
  "Relative mapped indicators do not measure demand, foot traffic, revenue, rent, property availability or zoning.";
export function strength(r: Result) {
  const highest = Math.max(...r.components.map((v) => v ?? -1));
  if (highest < 0)
    return "Insufficient comparable indicators to identify a geographic strength.";
  return (
    factors[r.components.indexOf(highest)] +
    " is the strongest relative indicator at " +
    highest +
    " out of 100."
  );
}
const metricLabels: Record<string, string> = {
  nearest: "Nearest competitor (km)",
  partnerNearest: "Nearest complementary place (km)",
  density: "Commercial establishments per km²",
  coverage: "Building footprint fraction",
  buildingDensity: "Buildings per km²",
  roadDensity: "Road km per km²",
  majorDistance: "Nearest major road (km)",
  commercialClusterDistance: "Nearest commercial cluster center (km)",
  quadrants: "Competitors by quadrant (SW / SE / NW / NE)",
  competitorDensity: "Competitors per km²",
  partnerDensity: "Complementary places per km²",
  classifiedShare: "Classified fraction of nearby places",
  confidenceShare: "Fraction with confidence data",
  commercialConcentration: "Fraction in densest commercial cell",
};
export function reportRows(
  results: Result[],
  category: string,
  radius: number,
  weights: number[],
  meta: DatasetMetadata,
) {
  const rows: (string | number)[][] = [
    ["GeoJeo location analysis"],
    ["Business", category],
    ["Region", meta.city],
    ["Radius (mi, straight-line)", radius],
    ["Release", meta.release],
    ["Extracted", meta.extracted],
    ["Analysis date", new Date().toISOString()],
    [
      "Method",
      "Percentile ranks across eligible H3 cells. Overall score is their normalized weighted average.",
    ],
    ["Limitations", limitation],
    [
      "Attribution",
      "Overture Maps Foundation and contributors, OpenStreetMap contributors" +
        (meta.city === "Austin" ? ", City of Austin" : ""),
    ],
  ];
  for (const r of results) {
    rows.push(
      [],
      ["Location", r.name],
      ["Longitude", r.point[0]],
      ["Latitude", r.point[1]],
      ["Score", r.score ?? "Unavailable"],
      ["Interpretation", interpretation(r.score)],
      ["Data quality", r.quality],
      ["Strongest relative indicator", strength(r)],
    );
    const w = normalize(weights, r.components);
    factors.forEach((f, i) =>
      rows.push([f, r.components[i] ?? "Unavailable", "Weight", w[i]]),
    );
    for (const [key, v] of Object.entries(r.metrics))
      if (
        key !== "raw" &&
        !(
          r.metrics.raw[3] === null &&
          ["buildingDensity", "buildings", "coverage"].includes(key)
        ) &&
        !(
          r.metrics.raw[4] === null &&
          ["roadDensity", "majorDistance", "roadName"].includes(key)
        )
      )
        rows.push([
          metricLabels[key] ?? key,
          Array.isArray(v) ? v.join(" / ") : (v ?? "None in radius"),
        ]);
  }
  return rows;
}
export function csv(rows: (number | string)[][]) {
  return (
    "\uFEFF" +
    rows
      .map((row) =>
        row
          .map((v) => {
            let s = String(v);
            if (typeof v === "string" && /^[\s]*[=+@-]/.test(s)) s = "'" + s;
            return '"' + s.replaceAll('"', '""') + '"';
          })
          .join(","),
      )
      .join("\r\n")
  );
}
export function downloadReport(rows: (number | string)[][]) {
  const url = URL.createObjectURL(
    new Blob([csv(rows)], { type: "text/csv;charset=utf-8;" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "GeoJeo-analysis.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
