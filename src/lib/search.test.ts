import { describe, expect, it } from "vitest";
import type { Deal, DemoShop, DomainRequest, Shop, WaitingEntry } from "./api";
import { domainHits, inviteHit, nextRow, pageHits, personHits, shopHits, withOpened, type Hit } from "./search";

const NOW = Date.parse("2026-12-24T12:00:00Z");
const DEAL: Deal = { percentBp: 50, fixedPence: 10, capPence: 100, freeCardOrders: 0, offerOrdersPerMonth: 0, offerMonths: 0 };
const READY: Shop["cards"] = { till: "none", stripeConnected: true, stripeReady: true, squareConnected: false, squareReady: false, termsAccepted: "2026-12-23", acceptedDeal: DEAL, ownDeal: null };
const shop = (name: string, addressName: string, more: Partial<Shop> = {}): Shop => ({
  id: `id-${addressName}`,
  name,
  addressName,
  status: "open",
  ownerEmail: `owner@${addressName}.example`,
  createdAt: "2026-12-01T00:00:00Z",
  domains: [],
  cards: READY,
  plan: "BASIC",
  test: false,
  ...more,
});
const DEMOS = [{ id: "d1", name: "Lotus Demo", addressName: "lotus-demo" } as DemoShop];
const SHOPS = [
  shop("Old Lotus", "old-lotus", { status: "closed" }),
  shop("Lotus Test", "lotus-test", { test: true }),
  shop("Lotus House", "lotus-house"),
  shop("Golden Phoenix", "golden-phoenix", { cards: { ...READY, stripeReady: false }, domains: ["order.lotus.example"] }),
];
const person = (email: string, more: Partial<WaitingEntry> = {}): WaitingEntry => ({
  email,
  askedAt: "2026-12-21T12:00:00Z",
  lastSentAt: "2026-12-21T12:00:00Z",
  invitedAt: null,
  askedAgainAt: null,
  shopId: null,
  shopRemoved: false,
  answers: [],
  ...more,
});
const said = (shopName: string, message = "") => [{ at: "2026-12-21T12:00:00Z", shopType: "", shopName, pos: "", services: [], heardFrom: "", message }];

describe("shops in Search", () => {
  it("come by how well they fit, the real ones before test shops and demos", () => {
    expect(shopHits(SHOPS, DEMOS, "lotus").map((hit) => hit.title)).toEqual(["Lotus House", "Lotus Test", "Lotus Demo", "Old Lotus", "Golden Phoenix"]);
  });

  it("say what tells them apart, and the one thing that matters", () => {
    const [house, test, demo, old, phoenix] = shopHits(SHOPS, DEMOS, "lotus");
    expect(house).toEqual({ kind: "shop", href: "/shops/lotus-house", title: "Lotus House", detail: "lotus-house · owner@lotus-house.example", mark: undefined });
    expect([test, demo, old, phoenix].map((hit) => hit.mark?.text)).toEqual(["Test", "Demo", "Suspended", "Cards not finished"]);
  });

  it("are found by the link that a customer sent", () => {
    expect(shopHits(SHOPS, DEMOS, "https://order.dan.partners/lotus-house?table=3").map((hit) => hit.title)).toEqual(["Lotus House"]);
    expect(shopHits(SHOPS, DEMOS, "https://order.lotus.example").map((hit) => hit.title)).toEqual(["Golden Phoenix"]);
  });
});

describe("people in Search", () => {
  const list = [
    person("mei@pagoda.example", { answers: said("Pagoda", "I saw the Lotus demo.") }),
    person("lotus@mail.example"),
    person("joined@mail.example", { invitedAt: "2026-12-22T12:00:00Z", shopId: "id-lotus-house", answers: said("Lotus House") }),
    person("late@mail.example", { invitedAt: "2026-12-01T12:00:00Z", answers: said("Lotus Garden") }),
  ];

  it("say where they stand, so that Dan sees it before a page opens", () => {
    const hits = personHits(list, SHOPS, "lotus", NOW);
    expect(hits.map((hit) => [hit.title, hit.mark?.text])).toEqual([
      ["lotus@mail.example", "Waiting 3 days"],
      ["Lotus House", "Joined"],
      ["Lotus Garden", "Invite ended 15 Dec"],
      ["Pagoda", "Waiting 3 days"],
    ]);
    // Their name and email are not in the address.
    expect(hits[0].href).toMatch(/^\/people\/[0-9a-z]+$/);
    expect(hits[2].detail).toBe("late@mail.example");
  });

  it("open their shop once they have joined", () => {
    expect(personHits(list, SHOPS, "joined@", NOW)[0].href).toBe("/shops/lotus-house");
    expect(personHits(list, [], "joined@", NOW)[0].href).toBe("/shops/id-lotus-house");
  });
});

describe("domains in Search", () => {
  it("open where they stand in the Inbox", () => {
    const request = { shop: "s1", shopName: "Lotus House", addressName: "lotus-house", plan: "pro", domain: "order.lotus.example", status: "ready", requestedAt: "2026-12-20T00:00:00Z", removedAt: null } as DomainRequest;
    const [ready] = domainHits([request], "order.lotus");
    expect(ready).toMatchObject({ title: "order.lotus.example", detail: "Lotus House", mark: { text: "Ready to connect", tone: "ok" } });
    expect(ready.href).toMatch(/^\/inbox\?tab=domains&open=\w+$/);
    expect(domainHits([{ ...request, status: "waiting" }], "lotus house")[0].href).toMatch(/^\/inbox\?tab=domains&show=theirs&open=\w+$/);
    expect(domainHits([request], "phoenix")).toEqual([]);
  });
});

describe("pages in Search", () => {
  it("are all there before anything is typed, with their tabs", () => {
    expect(pageHits("").map((hit) => hit.title)).toEqual(["Home", "Inbox", "Join requests", "Domains", "Shops", "Test shops", "Demo shops", "People", "Ask AI", "Activity", "Terms", "AI keys", "Keys for Ask AI"]);
  });

  it("are found by the names they had before", () => {
    expect(pageHits("waiting list").map((hit) => hit.title)).toEqual(["People"]);
    expect(pageHits("own domains").map((hit) => hit.title)).toEqual(["Domains"]);
    expect(pageHits("OVERVIEW").map((hit) => hit.title)).toEqual(["Home"]);
    expect(pageHits("ask ai").map((hit) => hit.title)).toEqual(["Ask AI", "Keys for Ask AI"]);
    expect(pageHits("openrouter").map((hit) => hit.href)).toEqual(["/ai/keys"]);
    expect(pageHits("zzz")).toEqual([]);
  });
});

describe("an email that nobody has", () => {
  it("can be invited, and is not in the address", () => {
    const hit = inviteHit(" Mei@Pagoda.example ", ["other@pagoda.example", null]);
    expect(hit).toMatchObject({ title: "Invite mei@pagoda.example", email: "mei@pagoda.example" });
    expect(hit?.href).not.toContain("mei");
  });

  it("is not offered for half an email, nor for one that is here", () => {
    expect(inviteHit("mei@pagoda", [])).toBeNull();
    expect(inviteHit("mei@pagoda.example", ["MEI@pagoda.example"])).toBeNull();
  });
});

describe("what was opened last", () => {
  const hit = (n: number): Hit => ({ kind: "shop", href: `/shops/${n}`, title: `${n}` });

  it("comes first, is there once, and is kept for the last five", () => {
    const list = [1, 2, 3, 4, 5, 6].reduce<Hit[]>((all, n) => withOpened(all, hit(n)), []);
    expect(list.map((one) => one.title)).toEqual(["6", "5", "4", "3", "2"]);
    expect(withOpened(list, hit(4)).map((one) => one.title)).toEqual(["4", "6", "5", "3", "2"]);
  });
});

describe("the arrow keys", () => {
  it("go round at either end, and stay put with nothing to go to", () => {
    expect([nextRow(0, 3, "ArrowDown"), nextRow(2, 3, "ArrowDown"), nextRow(0, 3, "ArrowUp")]).toEqual([1, 0, 2]);
    expect([nextRow(0, 0, "ArrowDown"), nextRow(1, 3, "a")]).toEqual([0, 1]);
  });
});
