# How GeoJeo ranks locations

A score answers a narrow question. How do the mapped surroundings of this point compare with eligible locations in the same city for the same business type and radius? All weights and thresholds are product heuristics. They have not been trained on business outcomes.

## Geometry and eligibility

The reference grid uses H3 resolution 8. Within each study cell, the building index chooses the largest mapped footprint or building part with an occupant matching the selected category. Coffee shops, bakeries and restaurants also share food-service evidence. Ties are resolved by building ID and coordinates. The point used for ranking lies inside the footprint, and its displayed 3D label uses the roof height from the city model. The center must fall in the study rectangle in config/cities.json, outside mapped water and excluded land uses (parks, cemeteries, golf courses, forest, recreation grounds, reserves, military areas and airports where classified). A center needs at least 12 mapped commercial establishments and one building when building data are available. The commercial threshold prevents isolated cells from winning solely because they lack competitors. A drawn polygon restricts the candidate pool while retaining the full regional reference distribution.

The 8.2 km extraction buffer exceeds the largest supported search radius of 5 miles (8.047 km). Point queries use an RBush bounding-box search followed by a great-circle distance test. Circle area is πr² in km². Every reported distance is straight-line. The nearest competitor metric is censored at the search radius. A missing value means no matching place appeared inside that circle.

## Place classification

Records are deduplicated by Overture ID. Known closed places are excluded. Unknown operating status and missing contact fields are preserved. The classifier checks primary category, basic category, hierarchy and alternate categories. Direct competitors take precedence over complementary matches. Each record contributes at most once to each count.

Commercial activity counts mapped places in commercial taxonomy roots, including retail, services, healthcare, food, lodging, sports and entertainment. Competitors contribute to the commercial total but are excluded from the commercial score. Community landmarks and address points do not increase the commercial score. The editable partner mappings and optional importance multipliers are in config/categories.ts. A multi-category match uses the highest applicable multiplier.

## Five indicators

Here A is circle area, d is distance to a complementary place in km, and r is the radius in km. log1p(x) means ln(1+x). Log scaling limits the influence of very large counts when combining density and diversity.

| Factor | Weight | Raw indicator and rationale |
| --- | ---: | --- |
| Competition gap | 30% | Negative competitor count / A. Fewer direct competitors give a higher relative rank once coverage qualifies. |
| Complementary businesses | 25% | log1p(sum of importance / (1 + d/r) / A) + 0.4 × log1p(distinct complementary categories). Nearby places contribute more. The diversity term rewards different categories without letting category count dominate. |
| Commercial activity | 20% | log1p(noncompetitor commercial count / A) + 0.4 × log1p(distinct noncompetitor commercial categories). |
| Building density | 15% | log1p(building count / A) + log1p(footprint area in m² / A / 10,000). The second input expresses footprint coverage in percentage points. |
| Infrastructure | 10% | log1p(mapped road km / A) plus 1 / (1 + distance in km to the nearest major road). The proximity term is zero when none is mapped in the circle. |

Each raw value is converted to a percentile against eligible cells using 100 × (number below + half the number tied) / reference count. Percentiles are rounded to integers. An all-tied reference receives 50. The final score is the rounded weighted average. An unavailable component is displayed as unavailable. Effective weights are normalized over available components. A score requires at least three components, and all-zero sliders use the default weights. Comparisons recalculate all points under one configuration and dataset release.

The product labels are strong (80–100), promising (60–79), mixed (40–59) and weak (0–39). Candidates are sorted by score, breaking ties by H3 ID. The first six distinct areas at least max(1.15 km, 0.65 × radius in miles expressed as a numeric value in km) apart are retained. One representative is shown per named area. This spacing is a screening heuristic. A small drawn polygon can yield fewer recommendations.

## Infrastructure, concentration and quality

Building counts and spheroidal footprint areas are assigned to resolution 10 cells by a point on the footprint. Road edge lengths are assigned by edge midpoint. Circle totals use the corresponding cell centers. This trades exact circle clipping for lower latency. Large buildings and long segments near a circle boundary can be misallocated. Major-road distance uses the closest point on nearby motorway, trunk and primary road edges with a local planar projection followed by a great-circle distance.

Competitor concentration includes quadrant counts and the count of resolution 9 cells containing at least three competitors. Commercial clusters are resolution 9 cells with at least five nearby mapped commercial places. Proximity uses the nearest such cell center. The densest cell share is its commercial count divided by the commercial total. These thresholds describe clustering within this extract.

The detail panel reports the fraction of nearby records with categories and with dataset confidence. Individual confidence is a source attribute. Unknown opening status, duplicate venues with different IDs, incomplete categories, and changing business conditions can affect results. A building footprint does not describe occupancy, tenants or residents. Map context and exclusions depend on source coverage.
