import { describe, expect, it, vi } from "vitest";
import { createConnection, FINE } from "./connection";

function world(code: string | null, online = true) {
  const now = { code, online };
  const back = vi.fn();
  const ask = vi.fn(async () => now.code);
  const ownSite = vi.fn(async () => now.online);
  return { now, back, ask, ownSite, watch: createConnection({ ask, ownSite, back, now: () => 42 }) };
}

describe("who is silent", () => {
  it.each([
    ["the database, when the cloud answers that it could not do it", "internal", true, "database"],
    ["the cloud, when it takes too long", "no_answer", true, "cloud"],
    ["the cloud, when nobody can read what it says", "bad_answer", true, "cloud"],
    ["the cloud, when it cannot be reached and the app's own site can", "unreachable", true, "cloud"],
    ["this device, when neither can be reached", "unreachable", false, "device"],
    ["this device, when both take too long", "no_answer", false, "device"],
    ["this device, when an answer broke off and the app's own site cannot be reached", "bad_answer", false, "device"],
  ])("is %s", async (_, code, online, state) => {
    const { watch } = world(code, online);
    await watch.check();
    expect(watch.read()).toEqual({ state, triedAt: 42, busy: false });
  });

  it("is nobody, when the cloud only refuses", async () => {
    for (const code of [null, "unauthorized", "rate_limited"]) {
      const { watch, ownSite } = world(code);
      await watch.check();
      expect(watch.read()).toBe(FINE);
      expect(ownSite).not.toHaveBeenCalled();
    }
  });
});

describe("when it looks", () => {
  it("looks once for many calls that fail together, and not at a refusal", async () => {
    const { watch, ask } = world("unreachable");
    watch.heard("shop_not_found");
    watch.heard("unauthorized");
    watch.heard(null);
    expect(ask).not.toHaveBeenCalled();
    watch.heard("unreachable");
    watch.heard("unreachable");
    watch.heard("internal");
    await watch.check();
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("shows nothing when only one part failed: the cloud and its database answer", async () => {
    const { watch, back } = world(null);
    const heard = vi.fn();
    watch.subscribe(heard);
    watch.heard("internal");
    await watch.check();
    expect(watch.read()).toBe(FINE);
    expect(back).not.toHaveBeenCalled();
  });

  it("says that it tries again, and that all is well, once", async () => {
    const { watch, now, back } = world("no_answer");
    await watch.check();
    const again = watch.check();
    expect(watch.read()).toEqual({ state: "cloud", triedAt: 42, busy: true });
    await again;
    expect(back).not.toHaveBeenCalled();
    now.code = null;
    // Any call that goes well makes it look at once.
    watch.heard(null);
    await watch.check();
    expect(watch.read()).toBe(FINE);
    expect(back).toHaveBeenCalledTimes(1);
  });
});
