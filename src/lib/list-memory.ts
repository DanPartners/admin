/**
 * How each list was left: its address, the row that was opened, and what was
 * typed over it. Back from a shop or a person shows the same list, at the same
 * row. In this tab's memory only, and gone when Dan signs out.
 */

export function createListMemory() {
  const addresses = new Map<string, string>();
  const opened = new Map<string, string>();
  /** What was typed: the last of each list by its root, and all of them by the step of the browser's history they were typed in. */
  const typed = new Map<string, string>();
  let backTo: string | null = null;

  return {
    /** The list at `root`, such as `/shops`, now has this address, and these words typed over it. */
    left(root: string, address: string, words = "", step: string | null = null) {
      addresses.set(root, address);
      typed.set(root, words);
      if (step) typed.set(step, words);
    },
    /**
     * What was typed over the list, for a list that Dan comes back to: at this
     * step of the browser's history, or by a Back link. Nothing for one that he
     * opens anew. It is not in the address, because it can be an email.
     */
    wordsOf(root: string, step: string | null): string {
      return typed.get(backTo === root ? root : (step ?? "")) ?? "";
    },
    /** Whether a list stood at this step of the browser's history before: then its own Back or Forward led here. */
    wasAt(step: string | null): boolean {
      return step !== null && typed.has(step);
    },
    /** Where the list was left, or its own address. */
    addressOf(root: string): string {
      return addresses.get(root) ?? root;
    },
    open(root: string, id: string) {
      opened.set(root, id);
    },
    /** The row that was opened last. */
    openedIn(root: string): string | null {
      return opened.get(root) ?? null;
    },
    /** A Back link goes to the list. The browser does not know where it was. */
    goBackTo(root: string) {
      backTo = root;
    },
    /** Whether a Back link led here. It counts once. */
    cameBackTo(root: string): boolean {
      const here = backTo === root;
      backTo = null;
      return here;
    },
    forget() {
      addresses.clear();
      opened.clear();
      typed.clear();
      backTo = null;
    },
  };
}

/** The one for this browser tab. */
export const listMemory = createListMemory();

type BrowserSteps = {
  currentEntry: { index: number; key?: string } | null;
  entries: () => { url: string | null }[];
};

/** Names the step of this tab's history that the browser is at. Null in a browser that does not say. */
export function stepNow(steps = (window as { navigation?: BrowserSteps }).navigation): string | null {
  return steps?.currentEntry?.key ?? null;
}

/** The address one step back in this tab. Null in a browser that does not say. */
export function stepBefore(steps = (window as { navigation?: BrowserSteps }).navigation): string | null {
  const at = steps?.currentEntry?.index ?? 0;
  return at > 0 ? (steps?.entries()[at - 1]?.url ?? null) : null;
}
