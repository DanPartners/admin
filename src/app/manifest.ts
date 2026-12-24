import type { MetadataRoute } from "next";

/** What Dan admin is as an app of its own on a phone or a computer (RK, 24 Dec 2026, DAN-227). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Dan admin",
    short_name: "Dan admin",
    description: "What waits for Dan, every shop, and Dan's actions.",
    lang: "en-GB",
    start_url: "/",
    scope: "/",
    display: "standalone",
    // While it opens: the page's colour, and above it the menu's. The page itself then says which it is (layout.tsx).
    background_color: "#F4EFE4",
    theme_color: "#1B1916",
    // Rendered by scripts/render-icons.mjs. An iPhone uses src/app/apple-icon.png.
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // A long press on the icon, on Android and on a computer.
    shortcuts: [
      { name: "Inbox", url: "/inbox" },
      { name: "Shops", url: "/shops" },
      { name: "People", url: "/people" },
    ],
  };
}
