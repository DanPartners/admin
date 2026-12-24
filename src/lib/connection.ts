/*
 * Who is silent (DAN-227): this device, Dan's cloud, or the cloud's database.
 * The three need different things from Dan, so the frame says which it is.
 *
 * One rule: a call that fails in a way that could be any of them makes this
 * ask the cloud who is signed in, which needs nothing but the cloud and its
 * database. How that ends says it all. A call that failed for its own reason,
 * such as one shop that cannot be read, then changes nothing here.
 */

export type ConnectionState = "fine" | "device" | "cloud" | "database";
export type Connection = {
  state: ConnectionState;
  /** When it was last tried, while something is silent. */
  triedAt: number | null;
  busy: boolean;
};

export const FINE: Connection = { state: "fine", triedAt: null, busy: false };

/** How often it is tried again while something is silent and the page is in front. */
export const AGAIN_MS = 20_000;

/** These could be anybody's fault. */
const SILENT = new Set(["unreachable", "no_answer", "bad_answer", "internal"]);

/**
 * What an answer to the question who is signed in says. Null: it needs one look
 * more, at the app's own site. On a weak connection an answer can also take too
 * long or break off, and that is not the cloud's fault.
 */
export function stateOf(code: string | null): ConnectionState | null {
  switch (code) {
    case "unreachable":
    case "no_answer":
    case "bad_answer":
      return null;
    case "internal":
      return "database";
    default:
      // Any other answer came from a cloud that works, a refusal too.
      return "fine";
  }
}

type Ways = {
  /** Asks the cloud who is signed in. The code it failed with, or null. */
  ask: () => Promise<string | null>;
  /** Whether the app's own site answers: then this device has a connection. */
  ownSite: () => Promise<boolean>;
  /** It is fine again after a silence. */
  back: () => void;
  now?: () => number;
};

export type Watch = ReturnType<typeof createConnection>;

export function createConnection({ ask, ownSite, back, now = Date.now }: Ways) {
  let connection = FINE;
  let running: Promise<void> | null = null;
  const listeners = new Set<() => void>();

  function set(next: Connection) {
    connection = next;
    for (const listener of [...listeners]) listener();
  }

  async function look() {
    const code = await ask();
    const state = stateOf(code) ?? ((await ownSite()) ? "cloud" : "device");
    const wasSilent = connection.state !== "fine";
    set(state === "fine" ? FINE : { state, triedAt: now(), busy: false });
    if (state === "fine" && wasSilent) back();
  }

  function check(): Promise<void> {
    if (running) return running;
    // The line is there only once something is known to be silent, so a look while all is fine shows nothing.
    if (connection.state !== "fine") set({ ...connection, busy: true });
    running = look().finally(() => {
      running = null;
    });
    return running;
  }

  return {
    read: () => connection,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    check,
    /** A call to the cloud ended with this code, or well (null). */
    heard(code: string | null) {
      // The look itself is such a call.
      if (running) return;
      if (code !== null ? SILENT.has(code) : connection.state !== "fine") void check();
    },
  };
}
