import { afterEach, describe, expect, it, vi } from "vitest";
import { handOverCookie, NO_HAND_OVER } from "./hand-over";
import { parseSession } from "./session";

const NOW = Date.parse("2026-12-04T12:00:00Z");

describe("the stored admin sign-in (DAN-124)", () => {
  it("keeps a sign-in that has not ended", () => {
    const raw = JSON.stringify({ token: "dadm_x", email: "admin@slashie.app", endsAt: "2027-01-03T12:00:00Z" });
    expect(parseSession(raw, NOW)).toEqual({ token: "dadm_x", email: "admin@slashie.app", endsAt: "2027-01-03T12:00:00Z" });
  });

  it("drops one that has ended, is incomplete or is not JSON", () => {
    expect(parseSession(JSON.stringify({ token: "dadm_x", email: "a@b.c", endsAt: "2026-12-04T11:59:00Z" }), NOW)).toBeNull();
    expect(parseSession(JSON.stringify({ token: "dadm_x", email: "a@b.c" }), NOW)).toBeNull();
    expect(parseSession(JSON.stringify({ email: "a@b.c", endsAt: "2027-01-03T12:00:00Z" }), NOW)).toBeNull();
    expect(parseSession("{not json", NOW)).toBeNull();
    expect(parseSession("null", NOW)).toBeNull();
    expect(parseSession(null, NOW)).toBeNull();
  });

  it("keeps only the three fields", () => {
    const raw = JSON.stringify({ token: "dadm_x", email: "a@b.c", endsAt: "2027-01-03T12:00:00Z", extra: "no" });
    expect(Object.keys(parseSession(raw, NOW) ?? {})).toEqual(["token", "email", "endsAt"]);
  });
});

describe("why nobody is signed in", () => {
  const SESSION = { token: "dadm_x", email: "a@b.c", endsAt: "2999-01-01T00:00:00Z" };

  /** A browser of its own, with what it has kept. */
  async function browser(kept: Record<string, string> = {}) {
    const store = new Map(Object.entries(kept));
    const storage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value), removeItem: (key: string) => void store.delete(key) };
    vi.stubGlobal("window", { localStorage: storage, sessionStorage: { getItem: () => null }, addEventListener: () => {}, removeEventListener: () => {} });
    vi.resetModules();
    return { store, ...(await import("./session")) };
  }

  afterEach(() => vi.unstubAllGlobals());

  it("is nothing at the first visit", async () => {
    const { whyOut } = await browser();
    expect(whyOut()).toBeNull();
  });

  it("is that the sign-in has ended, when an old one is still in the browser", async () => {
    const { whyOut } = await browser({ "dan.admin.session": JSON.stringify({ ...SESSION, endsAt: "2020-01-01T00:00:00Z" }) });
    expect(whyOut()).toBe("ended");
  });

  it("is what ended it, until somebody signs in again", async () => {
    const { store, saveSession, endSession, whyOut } = await browser();
    saveSession(SESSION);
    expect([whyOut(), store.size]).toEqual([null, 1]);
    endSession("ended");
    expect([whyOut(), store.get("dan.admin.session")]).toEqual(["ended", "ended"]);
    saveSession(SESSION);
    expect(whyOut()).toBeNull();
    endSession("chosen");
    expect([whyOut(), store.size]).toEqual(["chosen", 0]);
  });

  it("is still known after a reload, unless Dan has signed out", async () => {
    for (const word of ["ended", "here_only"] as const) {
      const first = await browser();
      first.saveSession(SESSION);
      if (word === "ended") first.endSession("ended");
      else {
        first.endSession("chosen");
        first.signedOutHereOnly();
      }
      const again = await browser(Object.fromEntries(first.store));
      expect(again.whyOut()).toBe(word);
      again.saveSession(SESSION);
      expect(again.whyOut()).toBeNull();
    }
  });

  it("knows whether a sign-in is still the one that is there", async () => {
    const { saveSession, endSession, isSignedInWith } = await browser();
    saveSession(SESSION);
    expect([isSignedInWith("dadm_x"), isSignedInWith("dadm_old")]).toEqual([true, false]);
    endSession("chosen");
    expect(isSignedInWith("dadm_x")).toBe(false);
  });

  it("says that the cloud did not hear a sign-out, but not once somebody has signed in again", async () => {
    const { saveSession, endSession, signedOutHereOnly, whyOut } = await browser();
    saveSession(SESSION);
    endSession("chosen");
    expect(whyOut()).toBe("chosen");
    signedOutHereOnly();
    expect(whyOut()).toBe("here_only");
    saveSession(SESSION);
    signedOutHereOnly();
    expect(whyOut()).toBeNull();
  });

  it("moves the end of the sign-in that is there, and never brings back one that has gone", async () => {
    const { store, saveSession, renewSession, endSession, whyOut } = await browser();
    const kept = () => (JSON.parse(store.get("dan.admin.session") ?? "null") as { token: string; endsAt: string } | null);
    saveSession(SESSION);
    renewSession({ ...SESSION, endsAt: "2999-02-02T00:00:00Z" });
    expect(kept()?.endsAt).toBe("2999-02-02T00:00:00Z");
    // Its answer came after Dan had signed out.
    endSession("chosen");
    renewSession({ ...SESSION, endsAt: "2999-03-03T00:00:00Z" });
    expect([kept(), whyOut()]).toEqual([null, "chosen"]);
    // Or after somebody else had signed in.
    saveSession({ ...SESSION, token: "dadm_y" });
    renewSession({ ...SESSION, endsAt: "2999-04-04T00:00:00Z" });
    expect(kept()).toMatchObject({ token: "dadm_y", endsAt: SESSION.endsAt });
  });

  it("does not end a newer sign-in with what is said of an older one", async () => {
    const { store, saveSession, endSession, whyOut } = await browser();
    saveSession({ ...SESSION, token: "dadm_new" });
    endSession("ended", "dadm_old");
    expect([store.size, whyOut()]).toEqual([1, null]);
    endSession("ended", "dadm_new");
    expect([store.get("dan.admin.session"), whyOut()]).toEqual(["ended", "ended"]);
  });
});

describe("the first start of the app on an iPhone's home screen (DAN-227)", () => {
  const SESSION = { token: "dadm_x", email: "a@b.c", endsAt: "2999-01-01T00:00:00Z" };
  const ENDED = { ...SESSION, endsAt: "2020-01-01T00:00:00Z" };
  const pair = (session: typeof SESSION) => handOverCookie(session).split("; ")[0];

  /** What it has kept, and what it has done to its cookies, after it looked who is there. */
  async function start({ standalone, cookie, kept }: { standalone: boolean | undefined; cookie: string; kept?: string }) {
    const store = new Map(kept ? [["dan.admin.session", kept]] : []);
    const written: string[] = [];
    const localStorage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value), removeItem: (key: string) => void store.delete(key) };
    vi.stubGlobal("window", { localStorage, sessionStorage: { getItem: () => null }, navigator: standalone === undefined ? {} : { standalone }, matchMedia: () => ({ matches: false }) });
    vi.stubGlobal("document", {
      get cookie() {
        return cookie;
      },
      set cookie(text: string) {
        written.push(text);
      },
    });
    vi.resetModules();
    const { whyOut } = await import("./session");
    whyOut();
    return { kept: store.get("dan.admin.session") ?? null, written };
  }

  afterEach(() => vi.unstubAllGlobals());

  it("takes the sign-in that came along from Safari, and throws the cookie away", async () => {
    const { kept, written } = await start({ standalone: true, cookie: pair(SESSION) });
    expect(JSON.parse(kept ?? "")).toEqual(SESSION);
    expect(written).toEqual([NO_HAND_OVER]);
  });

  it("leaves it alone in Safari, where the app still has to come from, and on every other device", async () => {
    for (const standalone of [false, undefined]) {
      expect(await start({ standalone, cookie: pair(SESSION) })).toEqual({ kept: null, written: [] });
    }
  });

  it("keeps no sign-in that has ended, and never one in place of its own", async () => {
    expect(await start({ standalone: true, cookie: pair(ENDED) })).toEqual({ kept: null, written: [NO_HAND_OVER] });
    const own = JSON.stringify({ ...SESSION, token: "dadm_own" });
    expect((await start({ standalone: true, cookie: pair(SESSION), kept: own })).kept).toBe(own);
    expect((await start({ standalone: true, cookie: pair(SESSION), kept: JSON.stringify(ENDED) })).kept).toBe(JSON.stringify(SESSION));
  });

  it("finds nothing when no sign-in came along", async () => {
    expect(await start({ standalone: true, cookie: "a=1" })).toEqual({ kept: null, written: [] });
  });
});
