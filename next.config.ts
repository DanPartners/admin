import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  allowedDevOrigins: ["127.0.0.1"],
  // What a page was called before DAN-227: a bookmark, and the cloud's own words before that day. Not for good, so that a name can be used again.
  async redirects() {
    return [
      { source: "/waitlist", destination: "/people", permanent: false },
      { source: "/domains", destination: "/inbox?tab=domains", permanent: false },
      { source: "/demos", destination: "/shops?show=demo", permanent: false },
    ];
  },
  // Dan's admin is never shown inside another site.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          // This site's address and never which page. Google shows its sign-in button only to a site it is told of, so it cannot be "no-referrer" (DAN-227).
          { key: "Referrer-Policy", value: "strict-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
      // The installed app's worker: always the newest, and with no rights beyond this site.
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
  experimental: {
    // Every build starts clean. The hosting carries this cache from one build to
    // the next, and on 22 December 2026 it built the website's new pages with the
    // old globals.css (DAN-191).
    turbopackFileSystemCacheForBuild: false,
  },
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
