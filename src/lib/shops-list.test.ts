import { describe, expect, it } from "vitest";
import type { DemoShop, Shop, Usages } from "./api";
import {
  countShops,
  demoRows,
  filtersOn,
  fits,
  inOtherTabs,
  inTab,
  namedOrders,
  NOW_COUNTS,
  parseShopsView,
  shopRows,
  shopsPath,
  SHOPS_VIEW,
  unreadFigures,
  unreadIn,
  withoutFilters,
  type ShopsView,
} from "./shops-list";
import type { Usage, UsagePeriod } from "./usage";

const CARDS: Shop["cards"] = { till: "none", stripeConnected: false, stripeReady: false, squareConnected: false, squareReady: false, termsAccepted: null, acceptedDeal: null, ownDeal: null };
const shop = (name: string, more: Partial<Shop> = {}): Shop => ({
  id: `id-${name.toLowerCase()}`,
  name,
  addressName: name.toLowerCase(),
  status: "open",
  ownerEmail: `${name.toLowerCase()}@shop.example`,
  createdAt: "2026-12-01T00:00:00Z",
  domains: [],
  cards: CARDS,
  plan: "BASIC",
  test: false,
  ...more,
});
const usage = (orders: number, online: number, ever: number, last: string | null = ever > 0 ? "2026-12-20T18:00:00Z" : null): Usage => {
  const period = (key: UsagePeriod["key"], count: number): UsagePeriod => ({
    key,
    orders: count,
    salesPence: count * 1000,
    bySource: [
      { key: "online", orders: online, salesPence: online * 1000 },
      { key: "counter", orders: count - online, salesPence: (count - online) * 1000 },
    ],
    byFulfilment: [],
    byPayment: [],
  });
  return { periods: [period("today", 0), period("week", orders), period("month", orders * 4)], ordersEver: ever, lastOrderAt: last, lastSignInAt: null };
};

const SHOPS = [
  shop("Newest"),
  shop("Busy", { plan: "PRO" }),
  shop("Quiet"),
  shop("Halfway", { cards: { ...CARDS, stripeConnected: true } }),
  shop("Gone", { status: "closed", cards: { ...CARDS, stripeConnected: true } }),
  shop("Trial", { test: true }),
];
const USAGES: Usages = {
  "id-newest": usage(0, 0, 0),
  "id-busy": usage(40, 30, 900, "2026-12-24T10:00:00Z"),
  "id-quiet": usage(0, 0, 12, "2026-12-02T10:00:00Z"),
  "id-halfway": usage(5, 5, 5),
  "id-gone": usage(0, 0, 0),
  "id-trial": usage(0, 0, 0),
};
const names = (view: Partial<ShopsView>, typed = "") => shopRows(SHOPS, USAGES, { ...SHOPS_VIEW, ...view }, typed).map((row) => row.shop.name);

describe("the list's address", () => {
  const at = (address: string) => parseShopsView(new URL(address, "https://admin.example").searchParams);

  it("holds the tab, the filters, the period and the order, and nothing that is as usual", () => {
    expect(shopsPath()).toBe("/shops");
    expect(shopsPath({ show: "demo" })).toBe("/shops?show=demo");
    expect(shopsPath({ orders: "quiet", period: "month", sort: "sales" })).toBe("/shops?orders=quiet&period=month&sort=sales");
    expect(shopsPath({ sort: "name", dir: "desc" })).toBe("/shops?sort=name&dir=desc");
    expect(shopsPath({ sort: "name", dir: "asc" })).toBe("/shops?sort=name");
    // An order asked for without a direction goes its own first way.
    expect(at(shopsPath({ sort: "name" }))).toMatchObject({ sort: "name", dir: "asc" });
  });

  it("gives the same list back", () => {
    const view: ShopsView = { show: "test", state: "active", plan: "PRO", cards: "on", orders: "none", period: "today", sort: "last", dir: "asc" };
    expect(at(shopsPath(view))).toEqual(view);
    expect(filtersOn(view)).toBe(4);
    expect(withoutFilters(view)).toEqual({ ...view, state: null, plan: null, cards: null, orders: null });
  });

  it("leaves out what it does not know", () => {
    expect(at("/shops?show=all&state=broken&plan=gold&cards=1&orders=2&period=year&sort=size&dir=up")).toEqual(SHOPS_VIEW);
  });

  it("leaves out what a demo does not have", () => {
    expect(at("/shops?show=demo&state=active&plan=pro&cards=on&orders=quiet&sort=sales")).toEqual({ ...SHOPS_VIEW, show: "demo" });
    expect(at("/shops?show=demo&sort=orders&dir=asc")).toEqual({ ...SHOPS_VIEW, show: "demo", sort: "orders", dir: "asc" });
  });
});

describe("another tab", () => {
  const view: ShopsView = { ...SHOPS_VIEW, state: "active", plan: "PRO", period: "month", sort: "sales", dir: "asc" };

  it("keeps the filters and the order", () => {
    expect(inTab(view, "test")).toEqual({ ...view, show: "test" });
  });

  it("keeps for the demos only an order that they have, and the days for the way back", () => {
    expect(inTab(view, "demo")).toEqual({ ...SHOPS_VIEW, show: "demo", period: "month" });
    expect(inTab({ ...view, sort: "name", dir: "desc" }, "demo")).toEqual({ ...SHOPS_VIEW, show: "demo", period: "month", sort: "name", dir: "desc" });
    expect(parseShopsView(new URL(shopsPath(inTab(view, "demo")), "https://admin.example").searchParams)).toEqual(inTab(view, "demo"));
  });
});

describe("the filters", () => {
  it("keep the three lists apart", () => {
    expect(names({})).toEqual(["Newest", "Busy", "Quiet", "Halfway", "Gone"]);
    expect(names({ show: "test" })).toEqual(["Trial"]);
  });

  it("find the shops that need a hand, and never a suspended one unless it is asked for", () => {
    expect(names({ orders: "none" })).toEqual(["Newest"]);
    expect(names({ orders: "quiet" })).toEqual(["Quiet"]);
    expect(names({ cards: "unfinished" })).toEqual(["Halfway"]);
    expect(names({ cards: "unfinished", state: "suspended" })).toEqual(["Gone"]);
    expect(names({ state: "suspended" })).toEqual(["Gone"]);
    expect(names({ state: "active" })).toEqual(["Newest", "Busy", "Quiet", "Halfway"]);
  });

  it("do not take figures that could not be read for no orders", () => {
    expect(fits(SHOPS[0], null, { ...SHOPS_VIEW, orders: "none" })).toBe(false);
    expect(fits(SHOPS[0], undefined, { ...SHOPS_VIEW, orders: "quiet" })).toBe(false);
    expect(unreadFigures([{ usage: null }, { usage: undefined }, { usage: USAGES["id-busy"] }])).toBe(1);
  });

  it("count the shops whose figures could not be read, also when a filter for orders leaves them out", () => {
    const some: Usages = { ...USAGES, "id-newest": null, "id-busy": null, "id-gone": null, "id-trial": null };
    const unread = (view: Partial<ShopsView>, typed = "") => unreadIn(SHOPS, some, { ...SHOPS_VIEW, ...view }, typed);
    expect(unread({})).toBe(3);
    expect(unread({ plan: "PRO" })).toBe(1);
    expect(unread({}, "new")).toBe(1);
    // A suspended shop is never in this list, so nothing is missing from it.
    expect(unread({ orders: "quiet" })).toBe(2);
    expect(unread({ orders: "quiet", state: "suspended" })).toBe(1);
    // Not asked yet is not the same as not read.
    expect(unreadIn(SHOPS, null, SHOPS_VIEW, "")).toBe(0);
  });
});

describe("Home's counts", () => {
  it("are always as long as the list they open", () => {
    for (const { view, needsFigures } of NOW_COUNTS) {
      const opened = parseShopsView(new URL(shopsPath(view), "https://admin.example").searchParams);
      expect(countShops(SHOPS, USAGES, view, needsFigures)).toBe(shopRows(SHOPS, USAGES, opened, "").length);
    }
    expect(NOW_COUNTS.map(({ view, needsFigures }) => countShops(SHOPS, USAGES, view, needsFigures))).toEqual([5, 1, 1, 1, 1, 1]);
  });

  it("are empty, never 0, while the figures are not read", () => {
    expect(NOW_COUNTS.map(({ view, needsFigures }) => countShops(SHOPS, null, view, needsFigures))).toEqual([5, null, null, 1, 1, 1]);
  });
});

describe("the order", () => {
  it("is newest first, as the cloud gives it, until another is asked for", () => {
    expect(names({ dir: "asc" })).toEqual(["Gone", "Halfway", "Quiet", "Busy", "Newest"]);
    expect(names({ sort: "name", dir: "asc" })).toEqual(["Busy", "Gone", "Halfway", "Newest", "Quiet"]);
    expect(names({ sort: "orders" })).toEqual(["Busy", "Halfway", "Newest", "Quiet", "Gone"]);
  });

  it("puts a shop with nothing to compare last, whichever way it goes", () => {
    expect(names({ sort: "last" })).toEqual(["Busy", "Halfway", "Quiet", "Newest", "Gone"]);
    expect(names({ sort: "last", dir: "asc" })).toEqual(["Quiet", "Halfway", "Busy", "Newest", "Gone"]);
    expect(names({ sort: "online" }).slice(0, 2)).toEqual(["Halfway", "Busy"]);
    expect(names({ sort: "online", dir: "asc" }).slice(0, 2)).toEqual(["Busy", "Halfway"]);
  });

  it("leaves the list it was given as it was", () => {
    names({ sort: "name", dir: "asc" });
    expect(SHOPS[0].name).toBe("Newest");
  });

  it("has a name, and the one the list is in is always offered", () => {
    const labels = (view: Partial<ShopsView>) => namedOrders({ ...SHOPS_VIEW, ...view }).map((order) => order.label);
    expect(labels({})).toEqual(["Newest first", "Name, A to Z", "Latest order first", "Longest since an order", "Most orders", "Most sales", "Most online"]);
    expect(labels({ sort: "sales", dir: "asc" }).at(-1)).toBe("Least sales");
    expect(labels({ show: "demo" })).toEqual(["Newest first", "Name, A to Z", "Most orders"]);
  });
});

const demo = (name: string, more: Partial<DemoShop> = {}): DemoShop => ({
  id: `d-${name.toLowerCase()}`,
  name,
  addressName: name.toLowerCase(),
  createdAt: "2026-12-01T00:00:00Z",
  subdomain: false,
  subdomainAddress: `https://${name.toLowerCase()}.dan.partners`,
  ordersToday: 0,
  ...more,
});
const DEMOS = [demo("Elm", { ordersToday: 2 }), demo("Fair", { createdAt: "2026-12-20T00:00:00Z" }), demo("Mill", { ordersToday: 9 })];

describe("the demos", () => {
  const found = (view: Partial<ShopsView>, typed = "") => demoRows(DEMOS, { ...SHOPS_VIEW, ...view }, typed).map((row) => row.demo.name);

  it("go newest first, whatever order the cloud gives them in", () => {
    expect(found({})).toEqual(["Fair", "Elm", "Mill"]);
    expect(found({ dir: "asc" })).toEqual(["Elm", "Mill", "Fair"]);
    expect(found({ sort: "name", dir: "desc" })).toEqual(["Mill", "Fair", "Elm"]);
    expect(found({ sort: "orders" })).toEqual(["Mill", "Elm", "Fair"]);
    expect(DEMOS[0].name).toBe("Elm");
  });

  it("are found by what was typed", () => {
    expect(found({}, "order.dan.partners/mill")).toEqual(["Mill"]);
    expect(demoRows(DEMOS, SHOPS_VIEW, "d-elm")[0].because).toBe("d-elm");
  });
});

describe("a list in which nothing fits", () => {
  const all = { shops: SHOPS, usages: USAGES, demos: DEMOS };

  it("says which other tab has it", () => {
    expect(inOtherTabs(all, SHOPS_VIEW, "trial")).toEqual([{ show: "test", count: 1 }]);
    expect(inOtherTabs(all, SHOPS_VIEW, "mill")).toEqual([{ show: "demo", count: 1 }]);
    expect(inOtherTabs(all, { ...SHOPS_VIEW, show: "demo" }, "shop.example")).toEqual([
      { show: "real", count: 5 },
      { show: "test", count: 1 },
    ]);
  });

  it("goes by the filters too, which a demo does not have", () => {
    expect(inOtherTabs(all, { ...SHOPS_VIEW, plan: "BASIC" }, "trial")).toEqual([{ show: "test", count: 1 }]);
    expect(inOtherTabs(all, { ...SHOPS_VIEW, plan: "PRO" }, "trial")).toEqual([]);
    expect(inOtherTabs(all, { ...SHOPS_VIEW, plan: "PRO" }, "mill")).toEqual([]);
  });

  it("says nothing about what is not read yet", () => {
    expect(inOtherTabs({ shops: undefined, usages: null, demos: undefined }, SHOPS_VIEW, "trial")).toEqual([]);
    expect(inOtherTabs({ ...all, usages: null }, { ...SHOPS_VIEW, orders: "none" }, "")).toEqual([]);
  });
});

describe("the field over the list", () => {
  it("finds within the filters, and says what fitted when it was not the name", () => {
    expect(names({}, "qui")).toEqual(["Quiet"]);
    expect(names({ plan: "PRO" }, "qui")).toEqual([]);
    expect(shopRows(SHOPS, USAGES, SHOPS_VIEW, "busy@")[0].because).toBe("busy@shop.example");
    expect(shopRows(SHOPS, USAGES, SHOPS_VIEW, "busy")[0].because).toBeNull();
  });

  it("says the address name too, which a row of two lines shows for no other reason", () => {
    const chinese = shop("Busy", { name: "忙碌小館" });
    expect(shopRows([chinese], USAGES, SHOPS_VIEW, "busy")[0].because).toBe("busy");
    expect(shopRows([chinese], USAGES, SHOPS_VIEW, "小館")[0].because).toBeNull();
    expect(shopRows([chinese], USAGES, SHOPS_VIEW, "")[0].because).toBeNull();
    expect(demoRows([{ ...DEMOS[0], name: "榆樹" }], SHOPS_VIEW, "elm")[0].because).toBe("elm");
  });
});
