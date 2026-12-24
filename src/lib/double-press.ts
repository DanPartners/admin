const FINGER_MS = 300;
/** A mouse counts its clicks itself, so more time can be left for a slow double click. */
const MOUSE_MS = 500;

type Press = { detail: number; timeStamp: number };

/**
 * Is this press the second one of a double click that began at `first`? With a
 * mouse that is certain, so a quick press somewhere else is never lost. A finger
 * does not count everywhere: there, any press that comes so soon is taken for one.
 */
export function isSecondPress(press: Press, first: number, byMouse: boolean): boolean {
  return byMouse ? press.detail > 1 && press.timeStamp - first < MOUSE_MS : isHasty(press, first);
}

/** Something else came to stand here by itself, at `since`. A press so soon after it was meant for what stood here before. */
export function isHasty(press: Press, since: number): boolean {
  return press.timeStamp - since < FINGER_MS;
}

/**
 * What was pressed has closed, so the second press of a double click would fall
 * on whatever lay under it, and that one is dropped. `first` is when the first
 * press came, as its event says.
 */
export function dropSecondPress(first: number) {
  dropNextPress((press, byMouse) => isSecondPress(press, first, byMouse));
}

/** Other buttons stand where the pressed one was. A hasty press on them is dropped: one that comes sooner than this many ms. */
export function dropHastyPress(ms: number = FINGER_MS) {
  const since = performance.now();
  dropNextPress((press) => press.timeStamp - since < ms);
}

/** Drops the next press if it is a stray one, before anything hears of it. The focus stays where it is. */
function dropNextPress(isStray: (press: MouseEvent, byMouse: boolean) => boolean) {
  const done = new AbortController();
  const options = { capture: true, signal: done.signal };
  let byMouse = false;
  let dropped = false;

  function drop(event: MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
  }

  // A `mousedown` does not say whether it was a finger. What comes before it does.
  window.addEventListener("pointerdown", (event) => (byMouse = event.pointerType === "mouse"), options);
  window.addEventListener(
    "mousedown",
    (event) => {
      dropped = isStray(event, byMouse);
      if (dropped) drop(event);
      else done.abort();
    },
    options,
  );
  window.addEventListener(
    "click",
    (event) => {
      // Enter and Space have no `detail`.
      if (dropped && event.detail > 0) drop(event);
      done.abort();
    },
    options,
  );
}
