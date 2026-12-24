/**
 * Tells the styles when a phone's keyboard is open, and how much of the page it
 * lies over. After `viewport()` in the responsive-strategy skill (MIT,
 * (c) 2026 Batuhan Karasakal).
 *
 * iOS lays the keyboard over the page and only shrinks what is seen of it.
 * Android makes the page itself shorter (`interactive-widget` in the layout).
 */
export type View = {
  /** The height the page has. */
  page: number;
  /** The height that is seen of it, and where that starts. */
  seen: number;
  seenTop: number;
  /** Over 1 while someone has zoomed in with two fingers. */
  scale: number;
};

/** A browser's own bar that slides away is less than this. A keyboard is more. */
const KEYBOARD_MIN = 120;

/** How many pixels of the page's foot are under the keyboard. */
export function keyboardOver(view: View): number {
  if (Math.abs(view.scale - 1) > 0.01) return 0;
  const under = Math.round(view.page - view.seen - view.seenTop);
  return under >= KEYBOARD_MIN ? under : 0;
}

/** `tallest` is the most height the page has had at this width. */
export function keyboardIsOpen(view: View, tallest: number): boolean {
  return keyboardOver(view) > 0 || tallest - view.page >= KEYBOARD_MIN;
}

const TYPED_IN = 'textarea, [contenteditable="true"], input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"])';

/**
 * Keeps these on the root element up to date: `data-keyboard`, `--kb` (what the
 * keyboard covers of the page's foot) and `--seen-top` (how far an iPhone has
 * moved what is seen of the page down, to keep the field in view).
 */
export function watchKeyboard(): () => void {
  const root = document.documentElement;
  const seen = window.visualViewport;
  const touch = window.matchMedia("(any-pointer: coarse)");
  let width = window.innerWidth;
  let tallest = window.innerHeight;
  let over = 0;
  let frame = 0;

  function update() {
    frame = 0;
    // Turned on its side, a phone has other heights.
    if (window.innerWidth !== width) {
      width = window.innerWidth;
      tallest = 0;
    }
    tallest = Math.max(tallest, window.innerHeight);
    const view = {
      page: window.innerHeight,
      seen: seen?.height ?? window.innerHeight,
      seenTop: seen?.offsetTop ?? 0,
      scale: seen?.scale ?? 1,
    };
    const typing = document.activeElement?.matches(TYPED_IN) ?? false;
    const open = touch.matches && typing && keyboardIsOpen(view, tallest);
    const covered = open ? keyboardOver(view) : 0;
    root.style.setProperty("--kb", `${covered}px`);
    root.style.setProperty("--seen-top", `${covered > 0 ? view.seenTop : 0}px`);
    root.toggleAttribute("data-keyboard", open);
    // A form has just become shorter by that much, and the field in it may be under its new edge.
    if (covered > 0 && covered !== over && document.activeElement?.closest("dialog")) document.activeElement.scrollIntoView({ block: "nearest" });
    over = covered;
  }

  function soon() {
    frame ||= window.requestAnimationFrame(update);
  }

  update();
  const events = ["resize", "scroll"] as const;
  for (const event of events) seen?.addEventListener(event, soon);
  window.addEventListener("resize", soon);
  document.addEventListener("focusin", soon);
  document.addEventListener("focusout", soon);
  return () => {
    for (const event of events) seen?.removeEventListener(event, soon);
    window.removeEventListener("resize", soon);
    document.removeEventListener("focusin", soon);
    document.removeEventListener("focusout", soon);
    window.cancelAnimationFrame(frame);
    root.style.removeProperty("--kb");
    root.style.removeProperty("--seen-top");
    root.removeAttribute("data-keyboard");
  };
}
