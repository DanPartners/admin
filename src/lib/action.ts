import type { ReactNode } from "react";
import { problemOf } from "./answers";
import { AdminError } from "./api";
import type { EmailDeliveryWords } from "./format";

/*
 * Whatever Dan does is asked first, one question at a time (DAN-227). The
 * question belongs to the frame, and not to the row or the page that asked it:
 * an invited person leaves the Inbox at once, and a link that is shown only
 * once must not leave with them. What Dan types lives in the question and goes
 * as it closes, so the next one always starts empty.
 */

/** Something the cloud shows only once: a link to send, a link to open, or a key. */
export type Shown = {
  title: string;
  value: string;
  note: string;
  /** The words of a button that opens it in a new tab. Such a link is for Dan alone, so it is not offered for copying. */
  open?: string;
  /** How the cloud's own email of it went. */
  delivery?: EmailDeliveryWords;
};

/** What came of it. */
export type Done = {
  /** What was done, in one line over the foot of the page. */
  say?: string;
  /** There is something left to do, so the line stays until it is closed. */
  stays?: boolean;
  show?: Shown;
  /** The page that takes the place of this one, if Dan is still where it was asked: what it was about is gone. */
  go?: string;
};

/** One thing to type before it can be done. */
export type Field = {
  label: string;
  hint?: ReactNode;
  kind?: "line" | "email" | "text";
  /** Letters of one width: an address, where every character counts. */
  mono?: boolean;
  placeholder?: string;
  maxLength?: number;
  /** What is in it to begin with. */
  start?: string;
  /** What is wrong with it, in words, or null. */
  check: (typed: string) => string | null;
  /** Under this name what was typed is kept in this tab until it is sent: a press beside the question must not lose it. Never for what is typed to be sure. */
  keep?: string;
  testId?: string;
};

export type Action = {
  /** Names its parts for the browser tests: `suspend-dialog`, `suspend-confirm`. */
  id: string;
  /** The verb and whom or what it is about: "Suspend Pearl Party?". */
  title: string;
  /** What will happen. */
  body: ReactNode;
  /** The words of the button that does it. */
  confirm: string;
  /** It stops something or takes it away. */
  danger?: boolean;
  /** It can stop a shop that is serving, so on a busy evening the question says that first. */
  stopsShop?: boolean;
  field?: Field;
  run: (token: string, typed: string) => Promise<Done>;
  /** What else there is to say when the cloud refuses it, by the code it gives and its reasons: what still works, or a link to where it can be done. */
  refused?: (code: string, typed: string, reasons: string[]) => ReactNode;
};

/** The question that is open. It is the same object until something about it changes. */
export type Asked = {
  id: number;
  /** Null for something that was made elsewhere, in a form at the side, and is only shown here. */
  action: Action | null;
  /** For the browser tests. */
  testId: string;
  typed: string;
  /** What is wrong with what was typed. Said once Dan has tried, not while typing. */
  wrong: string | null;
  busy: boolean;
  /** Why it was not done, in words, and the cloud's code and reasons. */
  problem: string | null;
  code: string | null;
  reasons: string[];
  shown: Shown | null;
  /** What it shows has been copied or opened. */
  taken: boolean;
  /** Dan wants to leave before it was copied: it asks once more. */
  leaves: boolean;
};

type Ways = {
  /** Does it with the sign-in, and has everything on the screen read again. */
  act: (run: (token: string) => Promise<Done>) => Promise<Done>;
  say: (text: string, more: { stays?: boolean }) => void;
  /** The address of the page that is open. */
  where: () => string;
  /** `inPlace`: Back does not lead to the page that is open now. */
  go: (path: string, inPlace: boolean) => void;
};

export type Actions = ReturnType<typeof createActions>;

type Kept = Asked & {
  /** Closed while it was being done. It comes back with a link or a fault. */
  away: boolean;
  /** The page it was asked on. */
  from: string;
  /** The page of what was made. It opens once what is shown has been closed. */
  next: string | null;
};

export function createActions({ act, say, where, go }: Ways) {
  /** The first that is not away is on the screen. */
  let all: Kept[] = [];
  let last = 0;
  /** What was typed and not sent, by `Field.keep`. */
  const unsent = new Map<string, string>();
  const listeners = new Set<() => void>();

  const open = () => all.find((one) => !one.away) ?? null;

  function set(next: Kept[]) {
    all = next;
    for (const listener of [...listeners]) listener();
  }

  const change = (id: number, change: Partial<Kept>) => set(all.map((one) => (one.id === id ? { ...one, ...change } : one)));
  const drop = (id: number) => set(all.filter((one) => one.id !== id));

  /** One that was closed waits its turn: it never takes the place of a question that Dan is reading. */
  function bring(id: number, change: Partial<Kept>) {
    const found = all.find((one) => one.id === id);
    if (!found) return;
    const next = { ...found, ...change, away: false };
    set(found.away ? [...all.filter((one) => one !== found), next] : all.map((one) => (one === found ? next : one)));
  }

  function add(testId: string, action: Action | null, shown: Shown | null, next: string | null = null) {
    const { keep = "", start = "" } = action?.field ?? {};
    const typed = unsent.get(keep) ?? start;
    set([...all, { id: ++last, testId, action, shown, typed, wrong: null, busy: false, problem: null, code: null, reasons: [], taken: false, leaves: false, away: false, from: where(), next }]);
  }

  /** It is over. What was made has a page, which opens now if Dan is still where he made it. */
  function end({ id, from, next }: Kept) {
    drop(id);
    if (next && where() === from) go(next, false);
  }

  return {
    read: (): Asked | null => open(),
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    /** Asks Dan before it does this. What he has said yes to and is still being done comes back instead, so that it is not done twice. */
    ask(action: Action) {
      const same = all.find((one) => one.busy && one.action?.id === action.id && one.action.title === action.title);
      if (same) bring(same.id, {});
      else add(action.id, action, null);
    },

    /**
     * Shows something that a form has just made, and then opens the page `next`.
     * Not the other way round: a page that cannot be fetched loads the whole app
     * again, and what is shown only once would be gone.
     */
    show: (testId: string, shown: Shown, next: string | null = null) => add(testId, null, shown, next),

    type(typed: string) {
      const one = open();
      if (!one) return;
      if (one.action?.field?.keep) unsent.set(one.action.field.keep, typed);
      change(one.id, { typed, wrong: null });
    },

    /** Dan said yes. */
    async confirm(): Promise<void> {
      const one = open();
      if (!one?.action || one.busy || one.shown) return;
      const { action, id, from } = one;
      const typed = one.typed.trim();
      const wrong = action.field?.check(typed) ?? null;
      if (wrong) return change(id, { wrong });
      change(id, { busy: true, problem: null, code: null, wrong: null });
      try {
        const done = await act((token) => action.run(token, typed));
        unsent.delete(action.field?.keep ?? "");
        if (done.show) bring(id, { busy: false, shown: done.show });
        else drop(id);
        if (done.say) say(done.say, { stays: done.stays });
        if (done.go && where() === from) go(done.go, true);
      } catch (error) {
        bring(id, { busy: false, ...problemOf(error), reasons: error instanceof AdminError ? error.reasons : [] });
      }
    },

    /** What is shown was copied, or opened. */
    took() {
      const one = open();
      if (one) change(one.id, { taken: true, leaves: false });
    },

    /** Cancel, Escape, a press outside or Back. */
    close() {
      const one = open();
      if (!one) return;
      if (one.busy) return change(one.id, { away: true });
      // Closing it once more while it asks means to stay.
      if (one.leaves) return change(one.id, { leaves: false });
      if (one.shown && !one.shown.open && !one.taken) return change(one.id, { leaves: true });
      end(one);
    },

    /** Dan leaves what is shown, copied or not. */
    leave() {
      const one = open();
      if (one) end(one);
    },

    /** Another page is open. A question that nobody has answered went with the old one; what is being done and what is shown stay. */
    moved() {
      if (all.some((one) => !one.shown && !one.away)) set(all.filter((one) => one.shown || one.busy || one.problem).map((one) => (one.busy ? { ...one, away: true } : one)));
    },
  };
}
