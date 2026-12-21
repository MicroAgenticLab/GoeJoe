import type { NextConfig } from "next";
const config: NextConfig = {
  devIndicators: false,
  outputFileTracingRoot: process.cwd(),
  outputFileTracingIncludes: {
    "/": ["./data/us/*/manifest.json", "./public/data/**/*", "./data/**/*.gz"],
    "/discover": [
      "./data/us/*/manifest.json",
      "./public/data/**/*.json*",
      "./data/**/*.gz",
    ],
    "/api/discover": ["./public/data/**/*.json*", "./data/**/*.gz"],
    "/api/opportunity": ["./data/site-anchors/*.gz"],
    "/api/cities": ["./data/us/*.gz"],
    "/api/simulate": [
      "./data/site-anchors/*.gz",
      "./public/data/**/*",
      "./data/**/reference.json.gz",
    ],
    "/api/explore": ["./public/data/**/*", "./data/**/*.gz"],
  },
  async headers() {
    return [
      {
        source: "/city-models/:path*.pbf",
        headers: [
          { key: "Content-Encoding", value: "gzip" },
          { key: "Content-Type", value: "application/vnd.mapbox-vector-tile" },
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },
  poweredByHeader: false,
};
export default config;
