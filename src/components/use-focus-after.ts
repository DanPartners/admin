"use client";

import { useLayoutEffect, type RefObject } from "react";

/**
 * For a part of the page that can go away while the focus is in it, such as the
 * row of a demo that was just removed. The part that takes its place has the
 * focus then, or the one before it, and with none left the page itself.
 */
export function useFocusAfter(
  /** Something in that part. */
  inside: RefObject<HTMLElement | null>,
  /** Finds the part round it, and the others beside that: "tr". */
  part: string,
) {
  useLayoutEffect(() => {
    const here = inside.current?.closest(part);
    return () => {
      const around = here?.parentElement;
      if (!here || !around || !here.contains(document.activeElement)) return;
      const parts = () => [...around.children].filter((one) => one.matches(part));
      const at = parts().indexOf(here);
      // Once React has taken it away.
      queueMicrotask(() => {
        if (document.activeElement !== document.body) return;
        const left = around.isConnected ? parts() : [];
        const next = (left[at] ?? left.at(-1))?.querySelector<HTMLElement>("a, button") ?? document.getElementById("main");
        next?.focus({ preventScroll: true });
      });
    };
  }, [inside, part]);
}
