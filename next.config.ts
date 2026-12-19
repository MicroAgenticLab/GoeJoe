import type { NextConfig } from "next";
const config: NextConfig = {
  devIndicators: false,
  outputFileTracingRoot: process.cwd(),
  outputFileTracingIncludes: {
    "/": ["./public/data/**/*", "./data/**/*.gz"],
    "/discover": ["./public/data/**/*.json*", "./data/**/*.gz"],
    "/api/discover": ["./public/data/**/*.json*", "./data/**/*.gz"],
    "/api/cities": ["./data/us/*.gz"],
    "/api/simulate": ["./public/data/**/*", "./data/**/reference.json.gz"],
    "/api/explore": ["./public/data/**/*", "./data/**/*.gz"],
  },
  poweredByHeader: false,
};
export default config;
