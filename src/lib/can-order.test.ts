import { describe, expect, it } from "vitest";
import type { Activity, Deal, DomainRequest, OneShop, ShopNow } from "./api";
import { canOrder, planSince, sameDeal, takingOrders, type Part, type ShopParts } from "./can-order";

const NOW = Date.parse("2026-12-24T18:00:00Z");
const DEAL: Deal = { percentBp: 50, fixedPence: 10, capPence: 100, freeCardOrders: 0, offerOrdersPerMonth: 100, offerMonths: 6 };
const TERMS = { version: "2026-12-23", publishedAt: "2026-12-23T10:00:00Z", text: "" };
const SHOP: OneShop = {
  id: "s1",
  name: "Lotus House",
  addressName: "lotus-house",
  status: "open",
  ownerEmail: "mei@lotus.example",
  createdAt: "2026-12-01T00:00:00Z",
  domains: [],
  cards: { till: "none", stripeConnected: true, stripeReady: true, squareConnected: false, squareReady: false, termsAccepted: TERMS.version, acceptedDeal: DEAL, ownDeal: null },
  plan: "PRO",
  test: false,
  subdomain: false,
  subdomainAddress: "https://lotus-house.dan.partners",
};
const read = <T,>(data: T): Part<T> => ({ data, problem: null });
const READING: Part<never> = { data: undefined, problem: null };
const FAILED: Part<never> = { data: undefined, problem: "The Dan cloud did not answer in time." };
const OPEN: ShopNow = {
  opening: { open: true, reason: "owner", since: "2026-12-24T11:00:00Z" },
  dashboardOpen: true,
  uberConnected: false,
  waysReady: { table: false, collection: true, delivery: true, phoneNeeded: false, businessNeeded: false },
  itemsForSale: 42,
};
const NO_WAY = { table: false, collection: false, delivery: false, phoneNeeded: false, businessNeeded: false };
const closed = (reason: "owner" | "no_dashboard", since: string | null, dashboardOpen = false): Part<ShopNow> => read({ ...OPEN, opening: { open: false, reason, since }, dashboardOpen });
const domain = (name: string, status: DomainRequest["status"], more: Partial<DomainRequest> = {}): DomainRequest => ({
  shop: "s1",
  shopName: "Lotus House",
  addressName: "lotus-house",
  plan: "pro",
  domain: name,
  status,
  recordType: "CNAME",
  recordName: "order",
  recordValue: "x.example",
  provider: null,
  nameserver: null,
  found: null,
  foundValue: null,
  checkedAt: "2026-12-24T17:58:00Z",
  requestedAt: "2026-12-22T10:00:00Z",
  reason: null,
  removedAt: null,
  ...more,
});
const parts = (more: Partial<ShopParts> = {}): ShopParts => ({ shop: SHOP, now: read(OPEN), signedIn: true, terms: read(TERMS), domains: read([]), activity: [], ...more });
const ask = (more: Partial<ShopParts> = {}) => canOrder(parts(more), NOW);
const keys = (more: Partial<ShopParts>) => ask(more).lines.map((line) => line.key);

describe("can customers order?", () => {
  it("never says a plain yes: it names the ways that work, and what Dan cannot see", () => {
    const { answer, words, tell, lines } = ask();
    expect([answer, words, lines]).toEqual(["clear", "Yes, as far as Dan can see.", []]);
    expect(tell).toBe("Customers can order for collection and for delivery. Dan cannot see what is sold out, the hours of its menus, the printer, or the shop's own internet.");
    expect(ask({ now: read({ ...OPEN, waysReady: { ...NO_WAY, table: true } }) }).tell).toMatch(/^Customers can order at a table\. /);
  });

  it("says when the last order came with a yes, once that is known", () => {
    expect(ask({ lastOrderAt: "2026-12-24T17:31:00Z" }).tell).toContain("delivery. Its last order came 29 min ago. Dan cannot see");
    expect(ask({ lastOrderAt: null }).tell).toContain("delivery. It has had no order yet. Dan cannot see");
    // A demo's orders go after two hours.
    expect(ask({ shop: { ...SHOP, status: "demo" }, lastOrderAt: null }).tell).toContain("It has had no order in the last 2 hours.");
  });

  it("is no while nobody could order there, open or not, as the owner's own dashboard says", () => {
    const words = (more: Partial<ShopNow>) => ask({ now: read({ ...OPEN, ...more }) }).words;
    expect(words({ itemsForSale: 0 })).toBe("No. It has nothing for sale.");
    expect(words({ waysReady: NO_WAY })).toBe("No. No way to order works there.");
    expect(words({ waysReady: NO_WAY, itemsForSale: 0 })).toBe("No. It has nothing for sale, and no way to order works.");
    const open = ask({ now: read({ ...OPEN, itemsForSale: 0, dashboardOpen: false }) });
    expect(open).toMatchObject({ answer: "not_ready", tone: "bad", lines: [] });
    expect(open.tell).toBe("Tell the owner: the dashboard says Not open yet, and its Orders page lists what is left.");
    // Its dashboard has no Open the shop before that.
    const shut = ask({ now: read({ ...OPEN, itemsForSale: 0, opening: { open: false, reason: "no_dashboard", since: null } }), signedIn: false });
    expect(shut.words).toBe("No. It has nothing for sale.");
    expect(shut.tell).toMatch(/what is left\. After that they press Open the shop and leave that screen on\. Nobody is signed in there/);
  });

  it("is no for a suspended shop, whatever its owner's switch says, with the day from the log", () => {
    const stopped: Activity = { at: "2026-12-12T09:00:00Z", email: "dan@example.com", action: "closed_shop", shop: "s1", detail: "" };
    const shop = { ...SHOP, status: "closed" as const };
    expect(ask({ shop, activity: [stopped] })).toMatchObject({ answer: "suspended", tone: "bad", words: "No. You suspended it on 12 Dec.", lines: [] });
    expect(ask({ shop, activity: [{ ...stopped, shop: "s2" }] }).words).toBe("No. It is suspended.");
    expect(ask({ shop, activity: undefined, now: READING, terms: READING }).answer).toBe("suspended");
  });

  it("says who closed it and since when: its owner, or the cloud by itself", () => {
    expect(ask({ now: closed("owner", "2026-12-24T14:20:00Z") }).words).toBe("No. Its owner closed it at 14:20.");
    expect(ask({ now: closed("owner", "2026-12-23T14:20:00Z") }).words).toBe("No. Its owner closed it on 23 Dec.");
    expect(ask({ now: closed("no_dashboard", "2026-12-24T17:52:00Z") }).words).toBe("No. It closed by itself at 17:52, because no dashboard was open for five minutes.");
    expect(ask({ now: closed("no_dashboard", null) }).words).toBe("No. It closed by itself, because no dashboard was open for five minutes.");
  });

  it("says what to tell the owner, by what is on there", () => {
    const now = closed("owner", null);
    expect(ask({ now }).tell).toBe("Tell the owner to sign in, press Open the shop and leave that screen on.");
    expect(ask({ now, signedIn: false }).tell).toContain("Nobody is signed in there");
    expect(ask({ now, signedIn: undefined }).tell).not.toContain("Nobody");
    expect(ask({ now: closed("owner", null, true) }).tell).toBe("A dashboard is open there now. Tell the owner to press Open the shop on that screen.");
  });

  it("says that a shop which sells food cannot open without a phone number, and does not call that its owner's doing (DAN-273)", () => {
    const waysReady = { ...OPEN.waysReady!, phoneNeeded: true };
    const shut = (reason: "owner" | "no_dashboard", more: Partial<ShopNow> = {}) => ask({ now: read({ ...OPEN, waysReady, opening: { open: false, reason, since: "2026-12-24T14:20:00Z" }, dashboardOpen: false, ...more }) });
    expect(shut("owner").words).toBe("No. It closed at 14:20, and cannot open without a phone number.");
    expect(shut("owner").tell).toBe("Tell the owner to sign in, add a phone number (Settings, Shop), press Open the shop and leave that screen on.");
    expect(shut("no_dashboard").words).toBe("No. It closed by itself at 14:20, because no dashboard was open for five minutes. It cannot open again without a phone number.");
    expect(shut("owner", { dashboardOpen: true }).tell).toBe("A dashboard is open there now. Tell the owner to add a phone number (Settings, Shop) and press Open the shop on that screen.");
    expect(shut("owner", { itemsForSale: 0 }).tell).toContain("After that they add a phone number (Settings, Shop), press Open the shop and leave that screen on.");
    // One that is open stays open without one.
    expect(ask({ now: read({ ...OPEN, waysReady }) }).answer).toBe("clear");
  });

  it("says that no shop can open before its owner has said who runs it (DAN-312)", () => {
    const shut = (reason: "owner" | "no_dashboard", needs: { phoneNeeded?: boolean } = {}, since: string | null = "2026-12-24T14:20:00Z", more: Partial<ShopNow> = {}) =>
      ask({ now: read({ ...OPEN, waysReady: { ...OPEN.waysReady!, businessNeeded: true, ...needs }, opening: { open: false, reason, since }, dashboardOpen: false, ...more }) });
    expect(shut("owner").words).toBe("No. It closed at 14:20, and cannot open until its owner says who runs it.");
    expect(shut("owner").tell).toBe("Tell the owner to sign in, say who runs the shop (Settings, Shop), press Open the shop and leave that screen on.");
    expect(shut("no_dashboard").words).toBe("No. It closed by itself at 14:20, because no dashboard was open for five minutes. It cannot open again until its owner says who runs it.");
    // A new shop, still in its set-up, was never open.
    expect(shut("owner", {}, null).words).toBe("No. It is closed, and cannot open until its owner says who runs it.");
    // Both are missing: said together, as both are in one place.
    const both = shut("owner", { phoneNeeded: true });
    expect(both.words).toBe("No. It closed at 14:20, and cannot open until it has a phone number and its owner says who runs it.");
    expect(both.tell).toBe("Tell the owner to sign in, add a phone number and say who runs the shop (Settings, Shop), press Open the shop and leave that screen on.");
    expect(shut("owner", {}, null, { itemsForSale: 0 }).tell).toContain("After that they say who runs the shop (Settings, Shop), press Open the shop and leave that screen on.");
    // One that is open stays open.
    expect(ask({ now: read({ ...OPEN, waysReady: { ...OPEN.waysReady!, businessNeeded: true } }) }).answer).toBe("clear");
  });

  it("does not take Dan's own visit for the owner's screen", () => {
    const visit = (minutes: number, shop = "s1"): Activity[] => [{ at: new Date(NOW - minutes * 60_000).toISOString(), email: "dan@example.com", action: "opened_support", shop, detail: "" }];
    const now = closed("owner", null, true);
    const mayBeMine = "The dashboard that is open there may be your own visit. Tell the owner to sign in, press Open the shop and leave that screen on.";
    expect(ask({ now, activity: visit(20) }).tell).toBe(mayBeMine);
    expect(ask({ now, activity: visit(40) }).tell).toMatch(/^A dashboard is open there now/);
    expect(ask({ now, activity: visit(20, "s2") }).tell).toMatch(/^A dashboard is open there now/);
    expect(ask({ now, activity: undefined }).tell).toMatch(/^A dashboard is open there now/);
    // With nobody signed in it can only be Dan's.
    expect(ask({ now, signedIn: false }).tell).toBe(`${mayBeMine} Nobody is signed in there: if the password is lost, send a reset link.`);
  });

  it("does not take a shop that cannot be read for a closed one", () => {
    expect(ask({ now: read({ ...OPEN, opening: null }) })).toMatchObject({ answer: "unknown", tone: "warn" });
    expect(ask({ now: read({ ...OPEN, opening: null }) }).tell).toContain("could not open this shop");
    expect(ask({ now: FAILED })).toMatchObject({ answer: "unknown", tell: FAILED.problem });
  });
});

describe("an all clear", () => {
  it("waits until every part is read", () => {
    expect(ask({ now: READING }).answer).toBe("reading");
    expect(ask({ domains: READING }).answer).toBe("reading");
    expect(ask({ terms: READING }).answer).toBe("reading");
  });

  it("is not given when a part could not be read, and says which", () => {
    expect(ask({ domains: FAILED })).toMatchObject({ answer: "partly", tone: "warn" });
    expect(ask({ domains: FAILED, terms: FAILED }).tell).toContain("Not read: its own domains and the terms in force.");
    // Read before, but not this time: what it says may no longer be so.
    expect(ask({ now: { data: OPEN, problem: "The Dan cloud could not be reached." } }).answer).toBe("partly");
    expect(ask({ now: read({ ...OPEN, waysReady: null, itemsForSale: null }) }).tell).toContain("Not read: its ways to order and what is for sale.");
  });
});

describe("what is in the way", () => {
  const cards = (more: Partial<OneShop["cards"]>) => ({ ...SHOP, cards: { ...SHOP.cards, ...more } });

  it("is a shop that is open with nobody watching", () => {
    expect(keys({ now: read({ ...OPEN, dashboardOpen: false }) })).toEqual(["no-dashboard"]);
    expect(keys({ now: closed("owner", null) })).toEqual([]);
    // Dan's own visit does not watch it for its owner.
    const [mine] = ask({ signedIn: false }).lines;
    expect(mine).toMatchObject({ key: "no-dashboard", what: "It is open, but the dashboard that is open there may be your own visit." });
  });

  it("does not promise other ways to pay while cards are off", () => {
    const [line] = ask({ shop: cards({ stripeReady: false }) }).lines;
    expect(line.tell).toBe("Tell the owner: Settings, Integrations, Stripe says what is missing.");
  });

  it("is what is missing before cards work, and never that a shop wants none", () => {
    const what = (more: Partial<OneShop["cards"]>) => ask({ shop: cards(more) }).lines[0]?.what;
    expect(what({ stripeReady: false })).toBe("Cards are off: Stripe still needs details from the owner.");
    expect(what({ acceptedDeal: null })).toBe("Cards are off: the owner has not accepted Dan's deal.");
    expect(what({ till: "square" })).toBe("Cards are off: the shop chose Square, but Square is not connected.");
    expect(what({ till: "square", squareConnected: true })).toBe("Cards are off: Square is connected, but no location is picked.");
    expect(what({ stripeConnected: false, stripeReady: false, acceptedDeal: null })).toBeUndefined();
    // Its owner has started: Dan has reset the account since, or the shop has left Square.
    expect(what({ stripeConnected: false, stripeReady: false })).toBe("Cards are off: no Stripe account is connected.");
  });

  it("is Dan's own to do when no terms are in force", () => {
    const [line] = ask({ shop: cards({ acceptedDeal: null }), terms: read(null) }).lines;
    expect(line).toMatchObject({ key: "no-terms", go: { label: "Terms", href: "/terms" } });
    // Then nobody is asked to accept any either.
    expect(keys({ shop: cards({ acceptedDeal: null, termsAccepted: null }), terms: read(null) })).toEqual(["no-terms"]);
  });

  it("is an own address that Dan Basic does not have, with the one that works", () => {
    const [line] = ask({ shop: { ...SHOP, plan: "BASIC", subdomain: true, domains: ["order.lotus.example"] } }).lines;
    expect(line.what).toBe("lotus-house.dan.partners and order.lotus.example are off, because the shop is on Dan Basic.");
    expect(line.tell).toBe("Its ordering page works: order.dan.partners/lotus-house. The addresses come back on Dan Pro.");
    const [one] = ask({ shop: { ...SHOP, plan: "BASIC", subdomain: true } }).lines;
    expect(one.what).toBe("lotus-house.dan.partners is off, because the shop is on Dan Basic.");
    expect(one.tell).toContain("The address comes back on Dan Pro.");
    expect(keys({ shop: { ...SHOP, plan: "BASIC" } })).toEqual([]);
  });

  it("is a domain on its way, with whose move it is, and only this shop's", () => {
    const mine = [domain("a.example", "ready"), domain("b.example", "waiting", { found: "no_record" }), domain("c.example", "refused")];
    const lines = ask({ domains: read([...mine, domain("d.example", "ready", { shop: "s2" })]) }).lines;
    expect(lines.map((line) => [line.what, line.go?.label])).toEqual([
      ["a.example is ready, but not connected yet.", "Connect"],
      ["b.example waits for the owner's record. No record yet.", "See it"],
    ]);
    expect(lines[0].go?.href).toMatch(/^\/inbox\?tab=domains&open=\w+$/);
    expect(lines[1].go?.href).toMatch(/^\/inbox\?tab=domains&show=theirs&open=\w+$/);
    expect(lines[1].tell).toBe("Tell the owner: Settings, Domain shows the record to add where the domain's DNS is managed.");
    const [there] = ask({ domains: read([domain("e.example", "waiting", { provider: "Cloudflare" })]) }).lines;
    expect(there.tell).toBe("Tell the owner: Settings, Domain shows the record to add at Cloudflare.");
  });

  it("is a domain that cannot be connected on Dan Basic, with the address that works", () => {
    const basic = { shop: { ...SHOP, plan: "BASIC" as const }, domains: read([domain("a.example", "ready", { plan: "basic" }), domain("b.example", "waiting", { plan: "basic" })]) };
    const [ready, waiting] = ask(basic).lines;
    expect(ready).toMatchObject({ what: "a.example is ready, but the shop is on Dan Basic.", go: { label: "See it" } });
    expect(ready.tell).toBe("An own domain works only on Dan Pro. Tell the owner: customers order at order.dan.partners/lotus-house.");
    expect(waiting.what).toBe("b.example is on its way, but the shop is on Dan Basic.");
  });

  it("is terms or a deal that wait for the owner", () => {
    expect(ask({ shop: cards({ termsAccepted: "2026-11-30" }) }).lines[0].what).toBe("The newest terms (2026-12-23) are not accepted yet.");
    expect(ask({ shop: cards({ termsAccepted: null }) }).lines[0].what).toBe("Dan's terms (2026-12-23) are not accepted yet.");
    // They never take the orders away (DAN-270).
    expect(ask({ shop: cards({ termsAccepted: null }) }).lines[0].tell).toBe(
      "The dashboard asks the owner for that when it is next opened: in a band while customers can order, and with nothing else on the page once the shop is closed and nothing is left to finish.",
    );
    expect(keys({ shop: cards({ ownDeal: { ...DEAL, percentBp: 25 } }) })).toEqual(["own-deal"]);
    expect(keys({ shop: cards({ ownDeal: DEAL }) })).toEqual([]);
    expect(sameDeal(DEAL, null)).toBe(false);
  });

  it("is nothing at all for a demo, which never closes by itself", () => {
    const demo = { ...cards({ acceptedDeal: null, termsAccepted: null }), status: "demo" as const, subdomain: true, plan: "BASIC" as const };
    expect(ask({ shop: demo, now: read({ ...OPEN, dashboardOpen: false }) })).toMatchObject({ answer: "clear", lines: [] });
  });
});

describe("taking orders, in a word", () => {
  const word = (more: Partial<ShopParts> = {}) => {
    const { shop, now } = parts(more);
    return takingOrders(shop, now, NOW);
  };

  it("is Yes or No, with the time or the day since", () => {
    expect(word()).toEqual({ mark: { text: "Yes", tone: "ok" }, since: "11:00" });
    expect(word({ now: closed("owner", "2026-12-23T14:20:00Z") })).toEqual({ mark: { text: "No", tone: "bad" }, since: "23 Dec" });
    expect(word({ now: closed("owner", null) })?.since).toBeNull();
  });

  it("is never Yes for a suspended shop, whatever was read before", () => {
    expect(word({ shop: { ...SHOP, status: "closed" } })?.mark).toEqual({ text: "No, suspended", tone: "bad" });
  });

  it("is never Yes while nobody could order there", () => {
    expect(word({ now: read({ ...OPEN, itemsForSale: 0 }) })).toEqual({ mark: { text: "No, not ready", tone: "bad" }, since: null });
    expect(word({ now: read({ ...OPEN, waysReady: null, itemsForSale: null }) })?.mark.text).toBe("Yes");
  });

  it("is empty until it is read, and not known when it could not be", () => {
    expect(word({ now: READING })).toBeUndefined();
    expect(word({ now: FAILED })?.mark.text).toBe("Not known");
    expect(word({ now: read({ ...OPEN, opening: null }) })?.mark.text).toBe("Not known");
  });
});

describe("since when a shop is on its plan", () => {
  const moved = (detail: string, at: string, shop = "s1"): Activity => ({ at, email: "dan@example.com", action: "set_plan", shop, detail });

  it("is the newest line that names the plan it is on", () => {
    expect(planSince(SHOP, [moved("basic", "2026-12-20T09:00:00Z", "s2"), moved("pro", "2026-12-12T09:00:00Z"), moved("basic", "2026-12-02T09:00:00Z")])).toBe("2026-12-12T09:00:00Z");
  });

  it("is not known when the log does not have it", () => {
    expect(planSince(SHOP, [])).toBeNull();
    expect(planSince(SHOP, [moved("basic", "2026-12-12T09:00:00Z"), moved("pro", "2026-12-02T09:00:00Z")])).toBeNull();
  });
});
