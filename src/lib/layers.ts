/** Sums for what lies over the page: where a menu goes, and when a sheet closes. */

type Box = { left: number; right: number; top: number; bottom: number };
type Size = { width: number; height: number };

/** Between a menu and what opened it, and between a menu and the window's edge. */
const GAP = 6;
const EDGE = 12;

/**
 * Under the button and level with its left side. Where that does not fit it goes
 * to the other side, and it always stays inside the window.
 */
export function placeMenu(button: Box, menu: Size, view: Size): { left: number; top: number } {
  const most = view.width - menu.width - EDGE;
  const left = button.left + menu.width <= view.width - EDGE ? button.left : button.right - menu.width;

  const under = button.bottom + GAP;
  const over = button.top - menu.height - GAP;
  const lowest = view.height - menu.height - EDGE;
  const top = under <= lowest ? under : over >= EDGE ? over : lowest;

  return {
    left: Math.max(EDGE, Math.min(left, most)),
    top: Math.max(EDGE, top),
  };
}

/** A sheet closes when it was pulled down far enough, or with a quick flick. */
export function pullCloses(pulled: number, ms: number): boolean {
  if (pulled > 80) return true;
  return pulled > 20 && pulled / Math.max(1, ms) > 0.5;
}
