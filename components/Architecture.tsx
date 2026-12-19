export default function Architecture() {
  return (
    <section>
      <h3>From source to score</h3>
      <ol className="architecture">
        <li>
          <strong>Pinned Overture extract</strong>
          <span>
            Places, building footprints and transportation features share a
            release and city manifest.
          </span>
        </li>
        <li>
          <strong>Geographic filtering</strong>
          <span>
            A spatial index finds nearby features. Radius and polygon filters
            select records. H3 cells group buildings and commercial clusters.
          </span>
        </li>
        <li>
          <strong>Market comparisons</strong>
          <span>
            Explore ranks five geographic indicators. Discover matches peer
            areas by business mix and infrastructure density.
          </span>
        </li>
        <li>
          <strong>Scenario overlay</strong>
          <span>
            Proposed edits recalculate affected candidates against the original
            percentile reference.
          </span>
        </li>
      </ol>
      <p>
        U.S. Census boundaries and County Business Patterns supply separate
        national context. Startup benchmarks and user-entered costs appear in
        the financial worksheet.
      </p>
    </section>
  );
}
