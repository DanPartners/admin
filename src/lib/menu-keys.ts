import type { KeyboardEvent } from "react";

/**
 * Where a key moves the focus in a menu: the arrows go round, Home and End go to
 * the ends, and a letter goes to the next choice that starts with it. Null for a
 * key that is not the menu's.
 */
export function menuMove(
  key: string,
  /** The choice that has the focus, or -1. */
  at: number,
  choices: readonly string[],
): number | null {
  const count = choices.length;
  if (count === 0) return null;
  switch (key) {
    case "ArrowDown":
      return (at + 1) % count;
    case "ArrowUp":
      return at <= 0 ? count - 1 : at - 1;
    case "Home":
      return 0;
    case "End":
      return count - 1;
  }
  if (key.length !== 1 || key === " ") return null;
  const letter = key.toLowerCase();
  for (let step = 1; step <= count; step += 1) {
    const next = (at + step) % count;
    if (choices[next]?.trim().toLowerCase().startsWith(letter)) return next;
  }
  return null;
}

/** Moves the focus to another row of the menu that the key was pressed in. */
export function moveInMenu(event: KeyboardEvent<HTMLElement>, rows: string) {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const all = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(rows));
  const to = menuMove(
    event.key,
    all.findIndex((row) => row === document.activeElement),
    all.map((row) => row.textContent ?? ""),
  );
  if (to === null) return;
  event.preventDefault();
  all[to]?.focus();
}
