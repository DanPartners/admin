import { describe, expect, it, vi } from "vitest";
import { createSentLinks, inviteKey, resetKey } from "./sent-links";

describe("sent links", () => {
  it("keeps the newest link of each person and shop, with its time", () => {
    let now = "2026-12-24T18:42:00Z";
    const links = createSentLinks(() => new Date(now));
    links.keep(inviteKey("mei@lotus.example"), "https://dash.example/join#one", 14 * 24);
    now = "2026-12-24T18:45:00Z";
    links.keep(resetKey("a1"), "https://dash.example/reset#two", 24);
    now = "2026-12-24T18:46:00Z";
    links.keep(inviteKey("Mei@Lotus.example"), "https://dash.example/join#three", 14 * 24);
    expect(links.of(inviteKey("mei@lotus.example"))).toMatchObject({ link: "https://dash.example/join#three", at: "2026-12-24T18:46:00.000Z" });
    expect(links.of(resetKey("a1"))?.link).toBe("https://dash.example/reset#two");
    expect(links.of(resetKey("b2"))).toBeNull();
  });

  it("keeps when a reset link was emailed, and not the link: only the owner has it (DAN-294)", () => {
    const links = createSentLinks(() => new Date("2026-12-25T21:30:00Z"));
    links.keep(resetKey("a1"), null, 24);
    expect(links.of(resetKey("a1"))).toMatchObject({ link: null, at: "2026-12-25T21:30:00.000Z" });
  });

  it("gives none that has stopped working", () => {
    let now = "2026-12-24T18:42:00Z";
    const links = createSentLinks(() => new Date(now));
    links.keep(resetKey("a1"), "https://dash.example/reset#one", 24);
    now = "2026-12-25T18:41:00Z";
    expect(links.of(resetKey("a1"))?.link).toBe("https://dash.example/reset#one");
    now = "2026-12-25T18:42:00Z";
    expect(links.of(resetKey("a1"))).toBeNull();
  });

  it("drops one whose place a newer link has taken, and forgets them all", () => {
    const links = createSentLinks();
    const changed = vi.fn();
    const stop = links.subscribe(changed);
    links.keep(resetKey("a1"), "one", 24);
    links.keep(resetKey("b2"), "two", 24);
    links.drop(resetKey("a1"));
    links.drop(resetKey("a1"));
    expect(links.of(resetKey("a1"))).toBeNull();
    expect(links.of(resetKey("b2"))?.link).toBe("two");
    expect(changed).toHaveBeenCalledTimes(3);
    links.forget();
    expect(links.of(resetKey("b2"))).toBeNull();
    stop();
    links.keep(resetKey("c3"), "three", 24);
    expect(changed).toHaveBeenCalledTimes(4);
  });
});
