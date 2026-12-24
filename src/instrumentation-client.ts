import { opening } from "@/lib/opening";

/** Next calls this as it begins to open another page. What Back and Forward lead to is there already, and so is the page that is open. */
export function onRouterTransitionStart(url: string, way: "push" | "replace" | "traverse") {
  const { pathname, search } = new URL(url, window.location.href);
  if (way === "traverse" || pathname + search === window.location.pathname + window.location.search) opening.done();
  else opening.began();
}
