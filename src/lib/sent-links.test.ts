import { describe, expect, it, vi } from "vitest";
import { createSentLinks, inviteKey, resetKey } from "./sent-links";

describe("sent links", () => {
  it("keeps the newest link of each person and shop, with its time", () => {
    const times = ["2026-12-24T18:42:00Z", "2026-12-24T18:45:00Z", "2026-12-24T18:46:00Z"].map((at) => new Date(at));
    const links = createSentLinks(() => times.shift() as Date);
    links.keep(inviteKey("mei@lotus.example"), "https://dash.example/join#one");
    links.keep(resetKey("a1"), "https://dash.example/reset#two");
    links.keep(inviteKey("Mei@Lotus.example"), "https://dash.example/join#three");
    expect(links.of(inviteKey("mei@lotus.example"))).toEqual({ link: "https://dash.example/join#three", at: "2026-12-24T18:46:00.000Z" });
    expect(links.of(resetKey("a1"))?.link).toBe("https://dash.example/reset#two");
    expect(links.of(resetKey("b2"))).toBeNull();
  });

  it("drops one whose place a newer link has taken, and forgets them all", () => {
    const links = createSentLinks();
    const changed = vi.fn();
    const stop = links.subscribe(changed);
    links.keep(resetKey("a1"), "one");
    links.keep(resetKey("b2"), "two");
    links.drop(resetKey("a1"));
    links.drop(resetKey("a1"));
    expect(links.of(resetKey("a1"))).toBeNull();
    expect(links.of(resetKey("b2"))?.link).toBe("two");
    expect(changed).toHaveBeenCalledTimes(3);
    links.forget();
    expect(links.of(resetKey("b2"))).toBeNull();
    stop();
    links.keep(resetKey("c3"), "three");
    expect(changed).toHaveBeenCalledTimes(4);
  });
});
