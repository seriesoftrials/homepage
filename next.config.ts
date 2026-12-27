import type { NextConfig } from "next";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { applicationPages, applicationWritePath, currentApplicationPath } from "./content/application-pages.mjs";

const nextConfig: NextConfig = {
  async redirects() {
    return ["/application", currentApplicationPath, "/write"].map(source => ({
      source,
      destination: applicationWritePath,
      permanent: false,
    }));
  },
  // Preserve the original landing document and its native scroll behavior.
  rewrites() {
    const assets = readdirSync(resolve(process.cwd(), "grainy/public"), {
      withFileTypes: true,
    }).map((entry) => {
      const suffix = entry.isDirectory() ? "/:path*" : "";
      return {
        source: `/${entry.name}${suffix}`,
        destination: `/grainy/${entry.name}${suffix}`,
      };
    });
    return {
      beforeFiles: [
        ...["/", "/index.html"].map((source) => ({
          source,
          destination: "/grainy/index.html",
        })),
        { source: "/ver2", destination: "/grainy/ver2.html" },
        { source: "/intro", destination: "/grainy/intro.html" },
        { source: "/support", destination: "/grainy/support.html" },
        ...applicationPages.map(({ path }) => ({
          source: path,
          destination: `/grainy${path}.html`,
        })),
        { source: "/application.js", destination: "/grainy/application.js" },
        { source: "/support.js", destination: "/grainy/support.js" },
        { source: "/ver2-hero.js", destination: "/grainy/ver2-hero.js" },
        { source: "/shadcn.css", destination: "/grainy/shadcn.css" },
        { source: "/chunks/:path*", destination: "/grainy/chunks/:path*" },
        ...assets,
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
