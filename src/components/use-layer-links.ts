"use client";

import { useRouter } from "next/navigation";
import type { MouseEvent } from "react";
import { backStep } from "@/lib/back-step";

/** The page of this app a plain press on a link goes to. A new tab is up to the browser. */
function pagePressed(event: MouseEvent<HTMLElement>): URL | null {
  if (event.button !== 0) return null;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const { target } = event;
  const link = target instanceof Element ? target.closest("a") : null;
  if (!link?.href || link.target === "_blank") return null;
  const to = new URL(link.href);
  return to.origin === window.location.origin ? to : null;
}

/**
 * For what covers the page, as its `onClickCapture`: a link in it closes it.
 * The new page takes the place of the step that Back closes it with.
 */
export function useLayerLinks(close: () => void) {
  const router = useRouter();

  return (event: MouseEvent<HTMLElement>) => {
    const to = pagePressed(event);
    if (!to) return;
    close();
    // The very page underneath: there is nowhere to go.
    if (to.href === window.location.href) {
      event.preventDefault();
      return;
    }
    if (!backStep.follow()) return;
    event.preventDefault();
    router.replace(`${to.pathname}${to.search}${to.hash}`);
  };
}
