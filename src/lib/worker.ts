import { isInstalled } from "./hand-over";

/**
 * Starts the worker that says there is no connection (public/sw.js). Only the
 * installed app does: a browser has a page of its own for that, and an app has
 * none. In Chrome and Edge it then answers for the tabs of that browser too.
 * Not in development, where every file changes under it.
 */
export function startWorker() {
  if (process.env.NODE_ENV !== "production" || !isInstalled() || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {
    // Everything else works without it.
  });
}
