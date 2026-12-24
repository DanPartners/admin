/** What had the focus before each layer took it. */
const openers = new WeakMap<Element, HTMLElement>();

/**
 * Call it as a layer opens, before the focus goes in. Call what comes back once
 * the layer has gone: the focus returns to what opened it, unless something
 * else has taken it by then.
 */
export function rememberFocus(layer: Element): () => void {
  const now = document.activeElement;
  // Opened from a layer that is on its way out: that one's opener is still there.
  const leaving = now?.closest("dialog:not([open])");
  const opener = leaving ? openers.get(leaving) : now;
  if (opener instanceof HTMLElement) openers.set(layer, opener);

  // A moment later: while React changes the page it puts the focus back to where
  // it was, and that is in the layer.
  return () =>
    queueMicrotask(() => {
      const holder = document.activeElement;
      if (holder !== document.body && !layer.contains(holder)) return;
      const to = openers.get(layer);
      if (to?.isConnected) to.focus({ preventScroll: true });
    });
}
