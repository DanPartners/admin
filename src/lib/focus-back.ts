/** What had the focus before each layer took it, the last time that it opened. */
const openings = new WeakMap<Element, { opener: Element | null }>();

/**
 * Call it as a layer opens, before the focus goes in. Call what comes back once
 * the layer has gone: the focus returns to what opened it, unless something
 * else has taken it by then.
 */
export function rememberFocus(layer: Element): () => void {
  const now = document.activeElement;
  // Opened from a layer that is on its way out: that one's opener is still there.
  // In development React opens each layer twice, and by then the focus is in it.
  const known = layer.contains(now) ? layer : now?.closest("dialog:not([open])");
  const opening = { opener: known ? (openings.get(known)?.opener ?? null) : now };
  openings.set(layer, opening);

  // A moment later: while React changes the page it puts the focus back to where
  // it was, and that is in the layer.
  return () =>
    queueMicrotask(() => {
      const holder = document.activeElement;
      if (openings.get(layer) !== opening || (holder !== document.body && !layer.contains(holder))) return;
      const { opener } = opening;
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    });
}
