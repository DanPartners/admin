/*
 * What came of an action, in one line (DAN-227). One at a time: the next takes
 * its place. A plain line goes by itself after a while; a failure, or one that
 * leaves something to do, stays until it is closed. The frame shows it over the
 * foot of the page, and the Inbox shows it over its buttons instead.
 */

export type Notice = {
  id: number;
  text: string;
  tone: "plain" | "bad";
  /** It stays until it is closed or another takes its place. */
  stays: boolean;
};

/** How long a plain line stands. It waits while it is pointed at or has the focus. */
export const NOTICE_MS = 8_000;

export function createNotices() {
  let notice: Notice | null = null;
  let last = 0;
  /** The places that show it now. The newest one has it. */
  let places: symbol[] = [];
  const listeners = new Set<() => void>();
  const tell = () => {
    for (const listener of [...listeners]) listener();
  };

  return {
    read: () => notice,
    say(text: string, more: { tone?: Notice["tone"]; stays?: boolean } = {}) {
      const tone = more.tone ?? "plain";
      notice = { id: ++last, text, tone, stays: more.stays ?? tone === "bad" };
      tell();
    },
    /** Closes this one, or whatever is there. One that has taken its place meanwhile stays. */
    clear(id?: number) {
      if (!notice || (id !== undefined && notice.id !== id)) return;
      notice = null;
      tell();
    },
    /** A part of the page shows the line from now on. Call what comes back when it no longer does. */
    claim(place: symbol): () => void {
      places = [...places, place];
      tell();
      return () => {
        places = places.filter((other) => other !== place);
        tell();
      };
    },
    /** Which place shows it. */
    holder: () => places.at(-1) ?? null,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** The one for this browser tab. */
export const notices = createNotices();
