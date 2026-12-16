import type { NextConfig } from "next";
const config: NextConfig = {
  devIndicators: false,
  outputFileTracingRoot: process.cwd(),
  outputFileTracingIncludes: {
    "/api/explore": ["./public/data/*", "./data/reference.json.gz"],
  },
  poweredByHeader: false,
};
export default config;
