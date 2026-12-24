import { AdminError } from "./api";

/*
 * One memory of what the cloud answered, for the whole app (DAN-227). The
 * menu's number, Home and the Inbox ask the same questions: they share one
 * answer, so they never show two numbers, and a page that was open a moment
 * ago is there at once. It lives in this tab's memory only, belongs to one
 * sign-in, and is gone with it.
 */

/** Something to ask the cloud. The key says what it is, so make each question once (src/lib/questions.ts). */
export type Question<T> = { key: string; ask: (token: string) => Promise<T> };

/** What is known of one question. It is the same object until something about it changes. */
export type Known<T> = {
  /** Undefined until it was answered once. It stays when a later ask fails. */
  data: T | undefined;
  /** When it was read. */
  readAt: number | null;
  /** Why the last ask failed, in words, and the cloud's code. Null once an ask has gone well. */
  problem: string | null;
  code: string | null;
  /** It is being asked now. */
  busy: boolean;
  /** Dan did something after it was read, so it may no longer be so. */
  old: boolean;
};

/** Not asked yet. */
export const NOTHING: Known<never> = { data: undefined, readAt: null, problem: null, code: null, busy: false, old: false };

/** An answer this young is not asked for again as a page opens. */
export const FRESH_MS = 5_000;

/** Why something did not work, in words for Dan. */
export function problemOf(error: unknown): { problem: string; code: string } {
  if (error instanceof AdminError) return { problem: error.message, code: error.code };
  return { problem: "Something went wrong in the admin app. Load the page again, and try once more.", code: "app" };
}

type Slot = {
  question: Question<unknown>;
  known: Known<unknown>;
  /** The number of the last ask, and of the one whose answer is shown: an older answer never takes the place of a newer one. */
  asked: number;
  shown: number;
  running: Promise<void> | null;
  listeners: Set<() => void>;
};

export type Answers = ReturnType<typeof createAnswers>;

export function createAnswers(token: string, now: () => number = Date.now) {
  const slots = new Map<string, Slot>();

  function slotOf(question: Question<unknown>): Slot {
    const found = slots.get(question.key);
    if (found) return found;
    const slot: Slot = { question, known: NOTHING, asked: 0, shown: 0, running: null, listeners: new Set() };
    slots.set(question.key, slot);
    return slot;
  }

  function tell(slot: Slot, change: Partial<Known<unknown>>) {
    slot.known = { ...slot.known, ...change };
    for (const listener of [...slot.listeners]) listener();
  }

  function start(slot: Slot): Promise<void> {
    const number = ++slot.asked;
    const isNewest = () => number === slot.asked;
    const running = slot.question.ask(token).then(
      (data) => {
        if (number < slot.shown) return;
        slot.shown = number;
        // An answer to an ask from before the last action leaves it marked as old.
        tell(slot, { data, readAt: now(), problem: null, code: null, ...(isNewest() ? { busy: false, old: false } : {}) });
      },
      (error: unknown) => {
        if (isNewest()) tell(slot, { ...problemOf(error), busy: false });
      },
    );
    const done = running.finally(() => {
      if (slot.running === done) slot.running = null;
    });
    slot.running = done;
    tell(slot, { busy: true });
    return done;
  }

  function ask(question: Question<unknown>, freshMs = 0): Promise<void> {
    const slot = slotOf(question);
    const { readAt, old, problem } = slot.known;
    if (slot.running) return slot.running;
    if (!old && !problem && readAt !== null && now() - readAt < freshMs) return Promise.resolve();
    return start(slot);
  }

  const inUse = () => [...slots.values()].filter((slot) => slot.listeners.size > 0);

  return {
    read<T>(question: Question<T>): Known<T> {
      return (slots.get(question.key)?.known ?? NOTHING) as Known<T>;
    },

    /** The page shows this answer from now on: it is asked for, unless it was read a moment ago. Call what comes back when it no longer does. */
    subscribe(question: Question<unknown>, listener: () => void): () => void {
      const slot = slotOf(question);
      slot.listeners.add(listener);
      void ask(question, FRESH_MS);
      return () => {
        slot.listeners.delete(listener);
      };
    },

    /** Asks again, or shares the ask that is under way. Ends when the answer is there, or has failed. */
    ask,

    /**
     * Dan did something. Whatever is on the screen is asked for again, also
     * what is being asked now, because that ask began before. The rest is
     * marked as old and is asked for when a page needs it.
     */
    changed(): Promise<void> {
      for (const slot of slots.values()) if (slot.known.data !== undefined) tell(slot, { old: true });
      return Promise.all(inUse().map(start)).then(() => undefined);
    },

    /** Asks again for what is on the screen and was read longer ago than this, or could not be read. */
    refresh(olderThanMs = 0): Promise<void> {
      return Promise.all(inUse().map((slot) => ask(slot.question, olderThanMs))).then(() => undefined);
    },
  };
}
