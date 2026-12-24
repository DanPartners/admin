/**
 * The next page is on its way, for longer than a moment (DAN-227). Next says
 * when that begins (src/instrumentation-client.ts), and the frame when the page
 * is there. Until then the old page stands, as if the press had done nothing.
 */
const MOMENT_MS = 150;

export function createOpening() {
  let isOn = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();

  function turn(on: boolean) {
    if (on === isOn) return;
    isOn = on;
    for (const listener of [...listeners]) listener();
  }

  return {
    read: () => isOn,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    began() {
      clearTimeout(timer);
      timer = setTimeout(() => turn(true), MOMENT_MS);
    },
    done() {
      clearTimeout(timer);
      turn(false);
    },
  };
}

/** The one of this browser tab. */
export const opening = createOpening();
