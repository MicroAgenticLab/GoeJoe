export default function MapLegend({
  study = false,
  discovery = false,
}: {
  study?: boolean;
  discovery?: boolean;
}) {
  const entries = [
    ...(!discovery ? [["#FFD600", "Ranked opportunity"]] : []),
    ["#865ac0", "Selected site"],
    [
      "#167451",
      discovery
        ? "Study boundary"
        : study
          ? "Opportunity zone"
          : "Category present / city boundary",
    ],
    ["#cf712e", "Competitor"],
    ["#427fad", "Complementary business"],
    ["#33815f", "Screened building"],
    ["#b3bcb7", "Other building"],
    ["#73857d", "Other mapped activity"],
    ...(!study
      ? [["#346273", "Marker cluster"]]
      : [
          ["#8f72a6", "Study radius / selected site"],
          ...(discovery
            ? []
            : [
                ["#537969", "Study boundary"],
                ["#db8058", "Commercial activity heatmap (warmer = denser)"],
              ]),
        ]),
  ];
  return (
    <details className="geo-map-key">
      <summary>Map legend</summary>
      <ul>
        {entries.map(([color, label]) => (
          <li key={label}>
            <i style={{ backgroundColor: color }} />
            {label}
          </li>
        ))}
      </ul>
      {study && <small>Numbers on ordinary dots count nearby markers.</small>}
    </details>
  );
}
