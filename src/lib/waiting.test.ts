import { describe, expect, it } from "vitest";
import type { Today } from "./api";
import { listed, servicesLine, waitingFor, waitingWords } from "./waiting";

const NOW = Date.parse("2026-12-23T12:00:00Z");
const daysAgo = (days: number) => new Date(NOW - days * 86_400_000).toISOString();
const person = (email: string, days: number, more: Partial<Today["waitlist"][number]> = {}) => ({ email, askedAt: daysAgo(days), invitedAt: null, shopId: null, ...more });
const domain = (name: string, status: Today["domainRequests"][number]["status"], shopName = "Lotus House") => ({ domain: name, shopName, status });
const today = (more: Partial<Today> = {}): Today => ({
  overview: {
    services: [
      { name: "Database", state: "ok", detail: "" },
      { name: "Uber Direct", state: "off", detail: "" },
      { name: "Google sign-in", state: "ok", detail: "" },
    ],
    counts: { shops: 4, openShops: 4, waitingToJoin: 0 },
  },
  waitlist: [],
  domainRequests: [],
  ...more,
});

describe("what is waiting for Dan (DAN-226)", () => {
  it("says so when nothing is", () => {
    expect(waitingFor(today(), NOW)).toEqual([]);
    expect(waitingWords([])).toBe("Nothing is waiting for you.");
  });

  it("counts the people with no invite yet, and says how long the first of them has waited", () => {
    const waiting = waitingFor(
      today({
        waitlist: [person("new@shop.example", 0), person("old@shop.example", 3), person("invited@shop.example", 9, { invitedAt: daysAgo(8) }), person("joined@shop.example", 20, { shopId: "s1" })],
      }),
      NOW,
    );
    expect(waiting).toEqual([{ key: "asked", count: 2, title: "2 people asked to join", note: "The first of them asked 3 days ago.", action: { label: "Invite", href: "/waitlist" } }]);
    expect(waitingWords(waiting)).toBe("2 things are waiting for you.");
  });

  it("names the one person, and the one domain with its shop", () => {
    const waiting = waitingFor(today({ waitlist: [person("mei@lotus.example", 1)], domainRequests: [domain("order.lotus.example", "ready")] }), NOW);
    expect(waiting.map((one) => [one.title, one.note])).toEqual([
      ["order.lotus.example is ready to connect", "For Lotus House. Its DNS points at Dan."],
      ["1 person asked to join", "mei@lotus.example asked 1 day ago."],
    ]);
    expect(waitingWords(waiting)).toBe("2 things are waiting for you.");
  });

  it("puts a service that is down first and a domain to take out of Vercel last, and leaves out what waits for the owner", () => {
    const waiting = waitingFor(
      today({
        overview: { services: [{ name: "Database", state: "ok", detail: "" }, { name: "Uber Direct", state: "down", detail: "It did not answer." }], counts: { shops: 1, openShops: 1, waitingToJoin: 1 } },
        waitlist: [person("mei@lotus.example", 2)],
        domainRequests: [domain("a.example", "removed"), domain("b.example", "waiting"), domain("c.example", "refused"), domain("d.example", "ready"), domain("e.example", "ready", "Elm")],
      }),
      NOW,
    );
    expect(waiting.map((one) => one.key)).toEqual(["down-Uber Direct", "ready", "asked", "removed"]);
    expect(waiting[0]).toMatchObject({ title: "Uber Direct is down", note: "It did not answer.", action: null });
    expect(waiting[1]).toMatchObject({ count: 2, title: "2 domains are ready to connect", note: "d.example and e.example. Their DNS points at Dan." });
    expect(waiting[3]).toMatchObject({ title: "a.example can come out of Vercel", note: "The owner of Lotus House removed it.", action: { label: "See it", href: "/domains" } });
    expect(waitingWords(waiting)).toBe("5 things are waiting for you.");
    expect(waitingWords(waiting.slice(0, 1))).toBe("1 thing is waiting for you.");
  });
});

describe("the services in one line", () => {
  it("says which work and which are not set up", () => {
    expect(servicesLine(today().overview.services)).toBe("Database and Google sign-in are working. Not set up: Uber Direct.");
    expect(servicesLine([{ name: "Database", state: "ok", detail: "" }])).toBe("Database is working.");
  });

  it("lists names as a sentence does, and no more than asked", () => {
    expect(listed(["a", "b", "c"])).toBe("a, b and c");
    expect(listed(["a", "b", "c", "d", "e"], 3)).toBe("a, b, c and 2 more");
    expect(listed(["a", "b", "c"], 3)).toBe("a, b and c");
  });
});
