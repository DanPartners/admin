/**
 * On a phone, Back closes what lies over the page first, and leaves the page
 * second. While something covers the page, the browser's history holds one more
 * step for the same address. Closing it another way takes that step back.
 * Filters chosen in what covers the page go into that step: one visit to the
 * filters is one step, whichever way they are closed.
 */
export type StepHistory = {
  push: () => void;
  back: () => void;
  href: () => string;
  /** Puts an address in a new step, or in the one the browser is at. */
  show: (path: string, sameStep: boolean) => void;
};

export type BackStep = {
  /** Something covers the page. Call what comes back once it has gone. */
  cover: (close: () => void) => () => void;
  /** The browser went a step back or forward. */
  moved: () => void;
  /**
   * A link in what covers the page was followed. True when the new page has to
   * take the place of the extra step, or Back would need two presses there.
   */
  follow: () => boolean;
  /**
   * The page changes its own address. `sameStep` replaces the last step: Back
   * then undoes a whole search, not one letter of it.
   */
  show: (path: string, sameStep?: boolean) => void;
};

/** Longer than a browser takes for a step back. */
export const STEP_MS = 400;

export function createBackStep(
  history: StepHistory,
  later: (run: () => void) => void = queueMicrotask,
  soon: (run: () => void) => void = (run) => window.setTimeout(run, STEP_MS),
): BackStep {
  /** How to close each thing that is open. The one on top is the last. */
  let open: { close: () => void }[] = [];
  /** The address the extra step was made for, while there is one. */
  let heldAt: string | null = null;
  /** The address the page put in the extra step since then. */
  let shown: string | null = null;
  let ownMove = false;
  let waiting = false;
  /** What the page asked for while the browser was taking that step back. */
  let late: { path: string; sameStep: boolean }[] = [];

  function showLate() {
    const asked = late;
    late = [];
    for (const { path, sameStep } of asked) history.show(path, sameStep);
  }

  // One thing can open as another closes. Only what is left of that counts.
  function settle() {
    if (waiting) return;
    waiting = true;
    later(() => {
      waiting = false;
      if (open.length > 0 && heldAt === null) {
        heldAt = history.href();
        history.push();
      } else if (open.length === 0 && heldAt !== null) {
        // The page put something else in the address: that step is now its own.
        const same = heldAt === history.href();
        heldAt = null;
        shown = null;
        if (!same) return;
        ownMove = true;
        history.back();
      }
    });
  }

  return {
    cover(close) {
      const one = { close };
      open = [...open, one];
      settle();
      return () => {
        open = open.filter((other) => other !== one);
        settle();
      };
    },
    moved() {
      if (ownMove) {
        ownMove = false;
        showLate();
        return;
      }
      if (heldAt === null) return;
      // Back only closes what covers the page. What was chosen in it stays.
      if (shown !== null) history.show(shown, false);
      heldAt = null;
      shown = null;
      open.at(-1)?.close();
      settle();
    },
    follow() {
      const held = heldAt !== null;
      heldAt = null;
      shown = null;
      return held;
    },
    show(path, sameStep = false) {
      if (ownMove) {
        // Now it would go into the step that the browser is about to leave.
        if (late.length === 0) soon(showLate);
        late.push({ path, sameStep });
        return;
      }
      if (heldAt !== null) shown = path;
      history.show(path, heldAt !== null || sameStep);
    },
  };
}

/** The one for this browser tab. The frame passes it the browser's moves. */
export const backStep = createBackStep({
  push: () => window.history.pushState(null, ""),
  back: () => window.history.back(),
  href: () => window.location.href,
  // Nothing is asked of the web server, so a list starts loading at once.
  show: (path, sameStep) => {
    if (sameStep) window.history.replaceState(null, "", path);
    else window.history.pushState(null, "", path);
  },
});
