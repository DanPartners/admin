import { MOUSE } from "./frame";

/**
 * A button can go away once it was pressed: Restore shop, Try again, the yes to a
 * change. The part of the page that it was in gets its focus then, so that the
 * next Tab starts there and not at the top of the page. With a mouse it is the
 * field marked `data-focus-next`, where writing is what comes next. Give it to
 * `page` as its `ref`, with `tabIndex={-1}`.
 */
export function keepFocus(page: HTMLElement | null) {
  if (!page) return;
  let last: { button: Element; part: HTMLElement } | null = null;
  const remember = ({ target }: FocusEvent) => {
    if (target instanceof Element) last = { button: target, part: target.closest<HTMLElement>('[tabindex="-1"]') ?? page };
  };
  const gone = new MutationObserver(() => {
    if (!last || last.button.isConnected) return;
    const part = last.part.isConnected ? last.part : page;
    last = null;
    if (document.activeElement !== document.body) return;
    const next = window.matchMedia(MOUSE).matches ? part.querySelector<HTMLElement>("[data-focus-next]") : null;
    (next ?? part).focus({ preventScroll: true });
  });
  page.addEventListener("focusin", remember);
  gone.observe(page, { childList: true, subtree: true });
  return () => {
    page.removeEventListener("focusin", remember);
    gone.disconnect();
  };
}
