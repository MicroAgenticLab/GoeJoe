import type { XY } from "@/lib/model";
export default function ReportMap({
  points,
}: {
  points: { point: XY; role: string }[];
}) {
  if (!points.length) return null;
  const xs = points.map((p) => p.point[0]),
    ys = points.map((p) => p.point[1]);
  const w = Math.min(...xs),
    e = Math.max(...xs),
    s = Math.min(...ys),
    n = Math.max(...ys);
  const cos = Math.cos(((n + s) * Math.PI) / 360);
  const scale = Math.min(
    380 / Math.max(0.0001, (e - w) * cos),
    145 / Math.max(0.0001, n - s),
  );
  return (
    <figure>
      <svg
        viewBox="0 0 420 175"
        role="img"
        aria-label="Geographic distribution of mapped opportunities and businesses, north up"
        style={{ width: "100%", maxHeight: 190, background: "#eef3ef" }}
      >
        <text x="8" y="16" fontSize="10" fill="#315644">
          N ↑
        </text>
        {points.map(({ point, role }, i) => (
          <circle
            key={i}
            cx={210 + (point[0] - (e + w) / 2) * scale * cos}
            cy={88 - (point[1] - (n + s) / 2) * scale}
            r={role === "Site" ? 5 : 2.5}
            fill={
              role === "Site"
                ? "#156447"
                : role === "Competitor"
                  ? "#b26127"
                  : "#397b9e"
            }
          />
        ))}
      </svg>
      <figcaption>
        Green · study sites　Orange · competitors　Blue · complementary
        businesses. Coordinates from the regional extract.
      </figcaption>
    </figure>
  );
}
