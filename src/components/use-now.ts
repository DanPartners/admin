"use client";

import { useSyncExternalStore } from "react";

/** "5 min ago" is never further behind than this. */
const STEP_MS = 30_000;

let now = 0;
let timer = 0;
const listeners = new Set<() => void>();

function read(): number {
  const at = Date.now();
  // Also back: somebody can set the clock of their device.
  if (Math.abs(at - now) >= STEP_MS) now = at;
  return now;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    timer = window.setInterval(() => {
      for (const one of [...listeners]) one();
    }, STEP_MS);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.clearInterval(timer);
  };
}

/** The time, for "3 hours ago" and "ends in 9 days": the same for the whole page, and new every half minute. */
export function useNow(): number {
  return useSyncExternalStore(subscribe, read, () => 0);
}
