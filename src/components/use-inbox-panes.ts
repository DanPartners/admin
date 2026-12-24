"use client";

import { useLayoutEffect, useState, type RefObject } from "react";

/** How many parts the Inbox shows side by side. Its styles know (`--panes` in src/app/inbox.css), because they measure the page and not the window. */
export function useInboxPanes(page: RefObject<HTMLElement | null>): number {
  const [panes, setPanes] = useState(1);
  useLayoutEffect(() => {
    const box = page.current;
    if (!box) return;
    const read = () => setPanes(Number(getComputedStyle(box).getPropertyValue("--panes")) || 1);
    read();
    const watch = new ResizeObserver(read);
    watch.observe(box);
    return () => watch.disconnect();
  }, [page]);
  return panes;
}
