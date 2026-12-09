import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page in this app is personal and rendered per request,
  // so Cache Components is left off on purpose.
  // The nutrition tables are read from disk at runtime by the estimate route.
  outputFileTracingIncludes: {
    "/api/meals/estimate": ["./data/foods.tsv.gz"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
    ];
  },
};

export default nextConfig;
