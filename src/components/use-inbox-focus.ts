"use client";

import { useEffect, useEffectEvent, type RefObject } from "react";

/** Nothing has the focus, or something that is no longer drawn. */
export function isFocusLost(): boolean {
  const holder = document.activeElement;
  return !holder || holder === document.body || holder.getClientRects().length === 0;
}

/**
 * What has the focus can go away: a button once its work is done, or a row that
 * somebody else has settled. `onLost` then finds another place for it.
 */
export function useInboxFocus(page: RefObject<HTMLElement | null>, /** A question lies over it. */ isAsked: boolean, onLost: () => void) {
  const lost = useEffectEvent(() => {
    if (isFocusLost()) onLost();
  });
  useEffect(() => {
    const box = page.current;
    if (!box) return;
    let holder: Node | null = null;
    const take = (event: FocusEvent) => {
      holder = event.target as Node;
    };
    // Dan has left it for something else. What was taken away is not on the page any more.
    const leave = () =>
      queueMicrotask(() => {
        if (holder?.isConnected && document.activeElement !== holder) holder = null;
      });
    const watch = new MutationObserver(() => {
      if (!holder || holder.isConnected) return;
      holder = null;
      lost();
    });
    box.addEventListener("focusin", take);
    box.addEventListener("focusout", leave);
    watch.observe(box, { childList: true, subtree: true });
    return () => {
      box.removeEventListener("focusin", take);
      box.removeEventListener("focusout", leave);
      watch.disconnect();
    };
  }, [page]);

  // A question gives it back to the button that opened it, but that one may have gone meanwhile.
  useEffect(() => {
    if (!isAsked) return;
    return () => {
      window.setTimeout(lost);
    };
  }, [isAsked]);
}
