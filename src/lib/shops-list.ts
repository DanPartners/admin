import type { DemoShop, Plan, Shop, Usages } from "./api";
import { matchDemo, matches, matchShop, type ShopMatch } from "./match";
import { cardsOf, kindOf, type CardsState, type ShopKind } from "./shop";
import { onlineShare, periodOf, type PeriodKey, type Usage } from "./usage";

/*
 * The list of shops (DAN-227): what it shows is in its address, so that Back,
 * a reload and a link from Home give the same list. Home counts with the same
 * rules as the filters, so a count is always the length of the list it opens.
 */

/** What the list can be put in order by. The cloud gives it newest shop first. */
export type ShopSort = "newest" | "name" | "last" | "orders" | "sales" | "online";
export type SortDir = "asc" | "desc";

export type ShopsView = {
  show: ShopKind;
  state: "active" | "suspended" | null;
  plan: Plan | null;
  cards: CardsState["state"] | null;
  /** `none`: it never took an order. `quiet`: it did, but not in the last 7 days. */
  orders: "none" | "quiet" | null;
  /** The days that orders, sales and the online share are counted for. */
  period: PeriodKey;
  sort: ShopSort;
  dir: SortDir;
};

export const SHOPS_VIEW: ShopsView = { show: "real", state: null, plan: null, cards: null, orders: null, period: "week", sort: "newest", dir: "desc" };

/** Which way a list goes when it is first put in that order. */
export function firstDir(sort: ShopSort): SortDir {
  return sort === "name" ? "asc" : "desc";
}

const SHOWS: ShopKind[] = ["real", "test", "demo"];
const SORTS: ShopSort[] = ["newest", "name", "last", "orders", "sales", "online"];
/** A demo has only the orders of the last two hours, and no sales. */
const DEMO_SORTS: ShopSort[] = ["newest", "name", "orders"];
const PERIOD_KEYS: PeriodKey[] = ["today", "week", "month"];

function one<T extends string>(allowed: readonly T[], value: string | null): T | null {
  return allowed.find((known) => known === value) ?? null;
}

/** The list that an address asks for. What it does not know is left out, and so is what a demo does not have. */
export function parseShopsView(params: Pick<URLSearchParams, "get">): ShopsView {
  const show = one(SHOWS, params.get("show")) ?? "real";
  const isDemo = show === "demo";
  const sort = one(isDemo ? DEMO_SORTS : SORTS, params.get("sort")) ?? SHOPS_VIEW.sort;
  const plan = params.get("plan");
  const view: ShopsView = {
    show,
    state: one(["active", "suspended"], params.get("state")),
    plan: plan === "pro" ? "PRO" : plan === "basic" ? "BASIC" : null,
    cards: one(["on", "unfinished", "none"], params.get("cards")),
    orders: one(["none", "quiet"], params.get("orders")),
    period: one(PERIOD_KEYS, params.get("period")) ?? SHOPS_VIEW.period,
    sort,
    dir: one(["asc", "desc"], params.get("dir")) ?? firstDir(sort),
  };
  return isDemo ? withoutFilters(view) : view;
}

export function shopsPath(view: Partial<ShopsView> = {}): string {
  const { show, state, plan, cards, orders, period, sort, dir } = { ...SHOPS_VIEW, ...view };
  const params = new URLSearchParams();
  if (show !== "real") params.set("show", show);
  if (state) params.set("state", state);
  if (plan) params.set("plan", plan.toLowerCase());
  if (cards) params.set("cards", cards);
  if (orders) params.set("orders", orders);
  if (period !== SHOPS_VIEW.period) params.set("period", period);
  if (sort !== SHOPS_VIEW.sort) params.set("sort", sort);
  if ((view.dir ?? firstDir(sort)) !== firstDir(sort)) params.set("dir", dir);
  const query = params.toString();
  return query ? `/shops?${query}` : "/shops";
}

/** How many filters are on. The tab, the period and the order are not filters. */
export function filtersOn(view: ShopsView): number {
  return [view.state, view.plan, view.cards, view.orders].filter(Boolean).length;
}

/** The same list with every filter off. */
export function withoutFilters(view: ShopsView): ShopsView {
  return { ...view, state: null, plan: null, cards: null, orders: null };
}

/**
 * The same list in another tab. The filters and the order go along, as far as
 * a demo has them. The days that are counted are a setting: they stay for the
 * way back.
 */
export function inTab(view: ShopsView, show: ShopKind): ShopsView {
  if (show !== "demo") return { ...view, show };
  const { sort, dir } = DEMO_SORTS.includes(view.sort) ? view : SHOPS_VIEW;
  return { ...withoutFilters(view), show, sort, dir };
}

/**
 * Whether a shop is in the list. No order yet, no order for 7 days and cards
 * not finished are for finding shops that need a hand: a suspended shop is in
 * none of them, unless Dan asks for the suspended ones. A shop whose figures
 * could not be read is in neither list about orders.
 */
export function fits(shop: Pick<Shop, "status" | "test" | "plan" | "cards">, usage: Usage | null | undefined, view: ShopsView): boolean {
  const suspended = shop.status === "closed";
  if (kindOf(shop) !== view.show) return false;
  if (view.state && suspended !== (view.state === "suspended")) return false;
  if (view.plan && shop.plan !== view.plan) return false;
  if (view.cards && cardsOf(shop.cards).state !== view.cards) return false;
  if (suspended && view.state !== "suspended" && (view.orders || view.cards === "unfinished")) return false;
  if (view.orders === "none") return usage?.ordersEver === 0;
  if (view.orders === "quiet") return !!usage && usage.ordersEver > 0 && periodOf(usage, "week").orders === 0;
  return true;
}

/** What Home counts under Right now. Two of them need every shop's figures. */
export const NOW_COUNTS: { label: string; view: Partial<ShopsView>; needsFigures: boolean }[] = [
  { label: "Real shops", view: {}, needsFigures: false },
  { label: "No order yet", view: { orders: "none" }, needsFigures: true },
  { label: "No order for 7 days", view: { orders: "quiet" }, needsFigures: true },
  { label: "Cards not finished", view: { cards: "unfinished" }, needsFigures: false },
  { label: "On Dan Pro", view: { plan: "PRO" }, needsFigures: false },
  { label: "Suspended", view: { state: "suspended" }, needsFigures: false },
];

/** How many shops are in such a list. Null when it needs figures that are not read. */
export function countShops(shops: Shop[], usages: Usages | null, view: Partial<ShopsView>, needsFigures: boolean): number | null {
  if (needsFigures && !usages) return null;
  const whole = { ...SHOPS_VIEW, ...view };
  return shops.filter((shop) => fits(shop, usages?.[shop.id], whole)).length;
}

/** A shop in the list, with its figures and with what made it fit the words that were typed, when that was not its name. */
export type ShopRow = { shop: Shop; usage: Usage | null | undefined; because: string | null };

/** Its address name too: a row of two lines shows that for no other reason. */
function becauseOf(match: ShopMatch, { name, addressName }: Pick<Shop, "name" | "addressName">, typed: string): string | null {
  return match.because ?? (matches(typed, [name]) ? null : addressName);
}

/** The shops of the view that fit what was typed, in its order. Shops that are level stay newest first. */
export function shopRows(shops: Shop[], usages: Usages | null, view: ShopsView, typed: string): ShopRow[] {
  const rows = shops.flatMap((shop): ShopRow[] => {
    const usage = usages?.[shop.id];
    const match = matchShop(shop, typed);
    return match && fits(shop, usage, view) ? [{ shop, usage, because: becauseOf(match, shop, typed) }] : [];
  });
  return sortRows(rows, view);
}

const byName = new Intl.Collator("en-GB", { sensitivity: "base", numeric: true });

function sortRows(rows: ShopRow[], { sort, dir, period }: ShopsView): ShopRow[] {
  const turn = dir === "asc" ? 1 : -1;
  if (sort === "newest") return dir === "desc" ? rows : [...rows].reverse();
  if (sort === "name") return [...rows].sort((a, b) => turn * byName.compare(a.shop.name, b.shop.name));
  // A shop with nothing to compare goes last, whichever way the list goes.
  return [...rows].sort((a, b) => {
    const [one, other] = [figureOf(a, sort, period), figureOf(b, sort, period)];
    if (one === null || other === null) return Number(one === null) - Number(other === null);
    return turn * (one - other);
  });
}

function figureOf({ usage }: ShopRow, sort: ShopSort, period: PeriodKey): number | null {
  if (!usage) return null;
  if (sort === "last") return usage.lastOrderAt ? Date.parse(usage.lastOrderAt) : null;
  const used = periodOf(usage, period);
  return sort === "orders" ? used.orders : sort === "sales" ? used.salesPence : onlineShare(used);
}

/** A demo in the list, with what made it fit the words that were typed, when that was not its name. */
export type DemoRow = { demo: DemoShop; because: string | null };

/** The demos that fit what was typed. The cloud gives them by their address name, so "newest first" is made here. */
export function demoRows(demos: DemoShop[], { sort, dir }: Pick<ShopsView, "sort" | "dir">, typed: string): DemoRow[] {
  const turn = dir === "asc" ? 1 : -1;
  const compare = (a: DemoShop, b: DemoShop) =>
    sort === "name" ? byName.compare(a.name, b.name) : sort === "orders" ? a.ordersToday - b.ordersToday : Date.parse(a.createdAt) - Date.parse(b.createdAt);
  return demos
    .flatMap((demo): DemoRow[] => {
      const match = matchDemo(demo, typed);
      return match ? [{ demo, because: becauseOf(match, demo, typed) }] : [];
    })
    .sort((a, b) => turn * compare(a.demo, b.demo));
}

/** What the three tabs have. What is not read yet is left out. */
export type AllShops = { shops: Shop[] | undefined; usages: Usages | null; demos: DemoShop[] | undefined };

/** The other tabs where the same words and filters do find something, for a list in which nothing fits. A demo has nothing to filter by. */
export function inOtherTabs({ shops = [], usages, demos = [] }: AllShops, view: ShopsView, typed: string): { show: ShopKind; count: number }[] {
  const countIn = (show: ShopKind) => {
    if (show !== "demo") return shopRows(shops, usages, inTab(view, show), typed).length;
    return filtersOn(view) === 0 ? demoRows(demos, view, typed).length : 0;
  };
  return SHOWS.filter((show) => show !== view.show)
    .map((show) => ({ show, count: countIn(show) }))
    .filter(({ count }) => count > 0);
}

/** The order in words, for the button over a list. */
export const SORT_WORDS: Record<ShopSort, Record<SortDir, string>> = {
  newest: { desc: "Newest first", asc: "Oldest first" },
  name: { asc: "Name, A to Z", desc: "Name, Z to A" },
  last: { desc: "Latest order first", asc: "Longest since an order" },
  orders: { desc: "Most orders", asc: "Fewest orders" },
  sales: { desc: "Most sales", asc: "Least sales" },
  online: { desc: "Most online", asc: "Least online" },
};

type NamedOrder = { sort: ShopSort; dir: SortDir; label: string };

/** The orders worth a name of their own. Last order is there both ways: who sells now, and who has gone quiet. */
const NAMED: Pick<NamedOrder, "sort" | "dir">[] = [
  { sort: "newest", dir: "desc" },
  { sort: "name", dir: "asc" },
  { sort: "last", dir: "desc" },
  { sort: "last", dir: "asc" },
  { sort: "orders", dir: "desc" },
  { sort: "sales", dir: "desc" },
  { sort: "online", dir: "desc" },
];

/** What the button over a list offers. The order it is in now is always one of them: a heading of the table turns any of them round. */
export function namedOrders({ show, sort, dir }: Pick<ShopsView, "show" | "sort" | "dir">): NamedOrder[] {
  const named = show === "demo" ? NAMED.filter((order) => DEMO_SORTS.includes(order.sort)) : NAMED;
  const isNamed = named.some((order) => order.sort === sort && order.dir === dir);
  return (isNamed ? named : [...named, { sort, dir }]).map((order) => ({ ...order, label: SORT_WORDS[order.sort][order.dir] }));
}

/** Shops whose own figures could not be read, among these. */
export function unreadFigures(rows: Pick<ShopRow, "usage">[]): number {
  return rows.filter((row) => row.usage === null).length;
}

/**
 * The same for a list. A filter for orders leaves such a shop out, and then
 * nothing on the page would say so: it is counted as if that filter were off,
 * among the active shops, which are all that this filter shows by itself.
 */
export function unreadIn(shops: Shop[], usages: Usages | null, view: ShopsView, typed: string): number {
  const all: ShopsView = view.orders ? { ...view, orders: null, state: view.state ?? "active" } : view;
  return unreadFigures(shopRows(shops, usages, all, typed));
}
