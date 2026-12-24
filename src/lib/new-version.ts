import { useSyncExternalStore } from "react";

/*
 * Whether a newer build of this app is live than the one that is open
 * (DAN-227). An installed app can stay open for days and has no reload button,
 * so its menu then has an Update row, as in Slashie's admin. It never loads by
 * itself: Dan may be typing.
 */

/** Coming back to the app asks again when the last time was longer ago than this. */
const AWAY_MS = 60_000;
/** Left open and in front, it asks this often. */
const EVERY_MS = 30 * 60_000;
/** Only the first answer says which build is open, so until that has come it asks this often. */
const FIRST_MS = 5_000;

/** The build that /api/version names, or null when something else answered, such as the sign-in page of a hotel's wifi. */
function buildIn(answer: unknown): string | null {
  if (typeof answer !== "object" || answer === null || !("build" in answer)) return null;
  return typeof answer.build === "string" && answer.build !== "" ? answer.build : null;
}

/** Keeps which build is open, and whether another one is live by now. The first answer is the open one's own: the page has only just been loaded. */
export function createVersionMemory() {
  let opened: string | null = null;
  let behind = false;
  const listeners = new Set<() => void>();
  return {
    hear(answer: unknown) {
      const build = buildIn(answer);
      if (!build) return;
      opened ??= build;
      behind = build !== opened;
      for (const changed of listeners) changed();
    },
    /** Which build is open is known. */
    knows: () => opened !== null,
    isBehind: () => behind,
    subscribe(changed: () => void) {
      listeners.add(changed);
      return () => {
        listeners.delete(changed);
      };
    },
  };
}

const memory = createVersionMemory();

/** True while a newer build is live than the one that is open. */
export function useNewVersion(): boolean {
  return useSyncExternalStore(memory.subscribe, memory.isBehind, () => false);
}

/** Asks which build is live: now, on coming back, and now and then. */
export function watchVersion(): () => void {
  let askedAt = 0;
  let soon: number | undefined;
  let isOver = false;

  async function ask() {
    askedAt = Date.now();
    window.clearTimeout(soon);
    try {
      const response = await fetch("/api/version", { cache: "no-store" });
      memory.hear(await response.json());
    } catch {
      // No connection for a moment. The next time will do.
      if (!memory.knows() && !isOver) soon = window.setTimeout(() => void ask(), FIRST_MS);
    }
  }

  function askInFront() {
    if (document.visibilityState === "visible" && Date.now() - askedAt > AWAY_MS) void ask();
  }

  void ask();
  document.addEventListener("visibilitychange", askInFront);
  const timer = window.setInterval(askInFront, EVERY_MS);
  return () => {
    isOver = true;
    window.clearTimeout(soon);
    document.removeEventListener("visibilitychange", askInFront);
    window.clearInterval(timer);
  };
}
