import { describe, expect, it } from "vitest";
import type { Deal, Shop } from "./api";
import { addressNameOf, askNow, bare, BUILT_IN_DEMOS, cardsOf, kindOf, missingDemos, orderingPage, ownAddressWorks, ownMainAddress, shopMark, shopPath, shopsAreBusy, visitorDashboard } from "./shop";

const DEAL: Deal = { percentBp: 50, fixedPence: 10, capPence: 100, freeCardOrders: 0, offerOrdersPerMonth: 100, offerMonths: 6 };
const NO_CARDS: Shop["cards"] = { till: "none", stripeConnected: false, stripeReady: false, squareConnected: false, squareReady: false, termsAccepted: null, acceptedDeal: null, ownDeal: null };
const READY = { ...NO_CARDS, stripeConnected: true, stripeReady: true, termsAccepted: "2026-12-23", acceptedDeal: DEAL };

describe("whether a shop can take cards", () => {
  it("needs a ready Stripe account and an accepted deal, as the cloud does", () => {
    expect(cardsOf(NO_CARDS)).toEqual({ state: "none", text: "None", missing: null });
    expect(cardsOf({ ...NO_CARDS, stripeConnected: true })).toEqual({ state: "unfinished", text: "Stripe not finished", missing: "stripe" });
    // The terms alone are not enough: this one read "On" until DAN-227.
    expect(cardsOf({ ...READY, acceptedDeal: null })).toEqual({ state: "unfinished", text: "Deal not accepted", missing: "deal" });
    expect(cardsOf(READY)).toEqual({ state: "on", text: "Stripe ready", missing: null });
  });

  it("is unfinished where the owner has accepted a deal and the account is gone, as after Reset Stripe", () => {
    expect(cardsOf({ ...NO_CARDS, acceptedDeal: DEAL })).toEqual({ state: "unfinished", text: "Stripe not connected", missing: "stripe_connection" });
  });

  it("looks at Square alone for a shop that is on Square (DAN-243)", () => {
    const square = { ...READY, till: "square" };
    expect(cardsOf(square)).toMatchObject({ state: "unfinished", text: "Square not connected" });
    expect(cardsOf({ ...square, squareConnected: true })).toMatchObject({ state: "unfinished", text: "Square not finished" });
    expect(cardsOf({ ...square, squareConnected: true, acceptedDeal: null })).toMatchObject({ state: "unfinished", text: "Deal not accepted" });
    expect(cardsOf({ ...square, squareConnected: true, squareReady: true })).toEqual({ state: "on", text: "Square ready", missing: null });
  });
});

describe("the one thing that matters most about a shop", () => {
  const shop = { status: "open" as const, cards: READY };

  it("is the suspension, then the cards, then that nobody has ordered", () => {
    expect(shopMark({ ...shop, status: "closed", cards: { ...NO_CARDS, stripeConnected: true } }, { ordersEver: 0 })).toEqual({ text: "Suspended", tone: "bad" });
    expect(shopMark({ ...shop, cards: { ...NO_CARDS, stripeConnected: true } }, { ordersEver: 0 })).toEqual({ text: "Cards not finished", tone: "warn" });
    expect(shopMark(shop, { ordersEver: 0 })).toEqual({ text: "No order yet", tone: "warn" });
    expect(shopMark(shop, { ordersEver: 3 })).toEqual({ text: "Active", tone: "ok" });
    expect(shopMark({ ...shop, status: "demo" })).toEqual({ text: "Demo", tone: "none" });
  });

  it("does not take figures that could not be read for no orders, nor a shop without cards for a fault", () => {
    expect(shopMark(shop, null).text).toBe("Active");
    expect(shopMark({ ...shop, cards: NO_CARDS }, { ordersEver: 9 }).text).toBe("Active");
  });
});

describe("a suspended shop", () => {
  it("is never asked what it does now: it would say that it is open", () => {
    expect(askNow({ status: "closed" })).toBe(false);
    expect(askNow({ status: "open" })).toBe(true);
    expect(askNow({ status: "demo" })).toBe(true);
  });
});

describe("a shop's addresses", () => {
  it("are its page here, its ordering page and, for a demo, the visitor's dashboard", () => {
    const shop = { id: "a1", addressName: "lotus-house" };
    expect(shopPath(shop)).toBe("/shops/lotus-house");
    expect(shopPath({ id: "a1", addressName: null })).toBe("/shops/a1");
    expect(orderingPage(shop)).toBe("https://order.dan.partners/lotus-house");
    expect(orderingPage({ addressName: null })).toBeNull();
    expect(visitorDashboard(shop)).toBe("https://online.dan.partners/shop/orders?demo=lotus-house");
    expect(bare("https://lotus-house.dan.partners/")).toBe("lotus-house.dan.partners");
  });

  it("include its own one on Dan Pro, and always for a demo", () => {
    expect(ownAddressWorks({ subdomain: true, plan: "PRO", status: "open" })).toBe(true);
    expect(ownAddressWorks({ subdomain: true, plan: "BASIC", status: "open" })).toBe(false);
    expect(ownAddressWorks({ subdomain: true, plan: "BASIC", status: "demo" })).toBe(true);
    expect(ownAddressWorks({ subdomain: false, plan: "PRO", status: "open" })).toBe(false);
  });

  it("say which one the cards are printed with, when it is the shop's own (DAN-258)", () => {
    const said = (mainAddress: string) => ({ mainAddress, subdomainAddress: "https://lotus-house.dan.partners", domains: ["order.lotus.example", "lotus.example"] });
    const shop = { status: "open" as const };
    expect(ownMainAddress(said("https://lotus-house.dan.partners"), shop)).toBe("https://lotus-house.dan.partners");
    expect(ownMainAddress(said("https://lotus.example"), shop)).toBe("https://lotus.example");
    // The address that always works, which is also what an own address that is stopped leaves behind.
    expect(ownMainAddress(said("https://order.dan.partners/lotus-house"), shop)).toBeNull();
    expect(ownMainAddress(said("https://other.example"), shop)).toBeNull();
    // A cloud that did not say.
    expect(ownMainAddress(undefined, shop)).toBeNull();
    // A demo keeps its own addresses on any plan. A suspended shop is told: its cards would not come back.
    expect(ownMainAddress(said("https://lotus.example"), { status: "demo" })).toBeNull();
    expect(ownMainAddress(said("https://lotus.example"), { status: "closed" })).toBe("https://lotus.example");
  });

  it("can be made of its name, and are left empty when nothing usable is left", () => {
    expect(addressNameOf("Lotus Kitchen")).toBe("lotus-kitchen");
    expect(addressNameOf("  Mei's Café & Bar! ")).toBe("meis-cafe-and-bar");
    expect(addressNameOf("Lotus 蓮花小館")).toBe("lotus");
    expect(addressNameOf("金鳳凰燒臘飯店")).toBe("");
    expect(addressNameOf("Wu")).toBe("");
    expect(addressNameOf("The Golden Phoenix Cantonese Kitchen and Roast Meats")).toBe("the-golden-phoenix-cantonese-kitchen-and");
  });
});

describe("the lists of shops", () => {
  it("are the real ones, the test shops and the demos", () => {
    expect(kindOf({ status: "open", test: false })).toBe("real");
    expect(kindOf({ status: "closed", test: false })).toBe("real");
    expect(kindOf({ status: "closed", test: true })).toBe("test");
    expect(kindOf({ status: "demo", test: false })).toBe("demo");
  });

  it("know the six built-in demos, and which of them are missing", () => {
    expect(BUILT_IN_DEMOS).toHaveLength(6);
    expect(missingDemos(BUILT_IN_DEMOS)).toEqual([]);
    expect(missingDemos(BUILT_IN_DEMOS.filter((demo) => demo.addressName !== "holly-craft")).map((demo) => demo.name)).toEqual(["Holly Craft"]);
  });
});

describe("busy evenings", () => {
  it("are Friday and Saturday from five to ten in London, in summer too", () => {
    expect(shopsAreBusy(Date.parse("2026-12-25T17:00:00Z"))).toBe(true);
    expect(shopsAreBusy(Date.parse("2026-12-26T21:59:00Z"))).toBe(true);
    expect(shopsAreBusy(Date.parse("2026-12-26T22:00:00Z"))).toBe(false);
    expect(shopsAreBusy(Date.parse("2026-12-25T16:59:00Z"))).toBe(false);
    expect(shopsAreBusy(Date.parse("2026-12-24T19:00:00Z"))).toBe(false);
    // 16:30 in UTC is half past five in London in July.
    expect(shopsAreBusy(Date.parse("2026-07-03T16:30:00Z"))).toBe(true);
  });
});
