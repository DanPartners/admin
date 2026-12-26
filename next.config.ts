import type { NextConfig } from "next";

/**
 * Where a page loads from and sends to (DAN-281): this site, Dan's cloud, and
 * Google's sign-in by the list Google gives for it. Whatever else gets into a
 * page, such as a picture in a model's answer, reaches nobody. The pages are
 * built once and are the same for everybody, so Next's own lines in them can
 * carry no nonce: 'unsafe-inline'.
 */
function pagePolicy(): string {
  const isDev = process.env.NODE_ENV === "development";
  // As in src/lib/api.ts.
  const cloud = new URL(process.env.NEXT_PUBLIC_DAN_CLOUD_URL ?? "http://localhost:2290").origin;
  const google = "https://accounts.google.com/gsi/";
  // React's error messages and Next's reloading, and the stand-in for Google. Never in what is built.
  const [devScripts, devConnections] = isDev ? [" 'unsafe-eval'", ` ws: ${process.env.NEXT_PUBLIC_DAN_STAND_IN_GOOGLE ?? ""}`] : ["", ""];
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' ${google}client${devScripts}`,
    `style-src 'self' 'unsafe-inline' ${google}style`,
    "img-src 'self' data:",
    `connect-src 'self' ${cloud} ${google}${devConnections}`,
    `frame-src ${google}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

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
          { key: "Content-Security-Policy", value: pagePolicy() },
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
