import type { DemoShop, MainAddress, OneShop, Shop } from "./api";
import type { Mark } from "./format";
import type { Usage } from "./usage";

/*
 * What a shop is, said in one place (DAN-227), so that a list, a count, Search
 * and the shop's own page never say two things. Every rule is the cloud's:
 * this only puts them in words.
 */

/** Where customers order, and where owners and visitors open the dashboard. Public addresses; a local run or a test names its own. */
export const ORDER_URL = (process.env.NEXT_PUBLIC_DAN_ORDER_URL ?? "https://order.dan.partners").replace(/\/+$/, "");
export const DASHBOARD_URL = (process.env.NEXT_PUBLIC_DAN_DASHBOARD_URL ?? "https://online.dan.partners").replace(/\/+$/, "");

/** The demos the cloud makes again when they are missing (its src/demos.rs): at its next start, or when Dan asks. */
export const BUILT_IN_DEMOS = [
  { addressName: "demo", name: "Takoyaki Party" },
  { addressName: "pearl-party", name: "Pearl Party" },
  { addressName: "mill-lane", name: "Mill Lane Café" },
  { addressName: "the-oak-room", name: "The Oak Room" },
  { addressName: "elm-and-co", name: "Elm & Co" },
  { addressName: "holly-craft", name: "Holly Craft" },
];

/** The built-in demos that are not there. */
export function missingDemos(demos: Pick<DemoShop, "addressName">[]): typeof BUILT_IN_DEMOS {
  return BUILT_IN_DEMOS.filter((demo) => !demos.some((shop) => shop.addressName === demo.addressName));
}

/** The shop that has the address name of a built-in demo: the cloud cannot make that demo while it has. */
export function shopInItsPlace(demo: { addressName: string }, shops: Pick<Shop, "name" | "addressName" | "status">[]): string | null {
  return shops.find((shop) => shop.addressName === demo.addressName && shop.status !== "demo")?.name ?? null;
}

/** The three lists of shops, a tab each. */
export type ShopKind = "real" | "test" | "demo";

export function kindOf(shop: Pick<Shop, "status" | "test">): ShopKind {
  return shop.status === "demo" ? "demo" : shop.test ? "test" : "real";
}

/** Its page here, by the name in its ordering address. An old shop without one goes by its id. */
export function shopPath(shop: Pick<Shop, "id" | "addressName">): string {
  return `/shops/${encodeURIComponent(shop.addressName ?? shop.id)}`;
}

/** Where customers order. It works on every plan. Null for a shop with no address name. */
export function orderingPage(shop: Pick<Shop, "addressName">): string | null {
  return shop.addressName ? `${ORDER_URL}/${encodeURIComponent(shop.addressName)}` : null;
}

/** A demo's dashboard for a visitor: no password, and nothing can be broken. */
export function visitorDashboard(demo: Pick<DemoShop, "id" | "addressName">): string {
  return `${DASHBOARD_URL}/shop/orders?demo=${encodeURIComponent(demo.addressName ?? demo.id)}`;
}

/** An address as it is read out: without https:// and the last slash. */
export function bare(address: string): string {
  return address.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

/** Its own <address>.dan.partners works: switched on, and on Dan Pro or a demo (DAN-52, DAN-121). */
export function ownAddressWorks(shop: Pick<OneShop, "subdomain" | "plan" | "status">): boolean {
  return shop.subdomain && (shop.plan === "PRO" || shop.status === "demo");
}

/**
 * The main address the cloud gives, when it is the shop's own dan.partners
 * address or one of its domains: the cards printed with it stop working on Dan
 * Basic. Null for the address that always works, and for a demo, which keeps
 * its own addresses on any plan (DAN-258). A suspended shop is told as well:
 * its cards would not come back when it opens again.
 */
export function ownMainAddress(said: MainAddress | undefined, shop: Pick<OneShop, "status">): string | null {
  if (!said || shop.status === "demo") return null;
  const own = [said.subdomainAddress, ...said.domains.map((domain) => `https://${domain}`)];
  return own.includes(said.mainAddress) ? said.mainAddress : null;
}

/** Whether a shop can take cards, and what is missing. `none`: its owner never started, which is no fault. */
export type CardsState = {
  state: "on" | "unfinished" | "none";
  /** Said wherever the cards are: "Stripe ready", "Deal not accepted". */
  text: string;
  missing: "stripe" | "stripe_connection" | "deal" | "square" | "square_connection" | null;
};

/**
 * The cloud's own rule (its src/payments.rs and src/square.rs): through Stripe
 * once the account is ready and a deal has been accepted, or on the shop's own
 * Square account once `squareReady`. Newer terms do not switch cards off. One
 * with a deal and no account had it reset by Dan, or has left Square.
 */
export function cardsOf(cards: Shop["cards"]): CardsState {
  if (cards.till === "square") {
    if (cards.squareReady) return { state: "on", text: "Square ready", missing: null };
    if (!cards.squareConnected) return { state: "unfinished", text: "Square not connected", missing: "square_connection" };
    return cards.acceptedDeal ? { state: "unfinished", text: "Square not finished", missing: "square" } : { state: "unfinished", text: "Deal not accepted", missing: "deal" };
  }
  if (!cards.stripeConnected) return cards.acceptedDeal ? { state: "unfinished", text: "Stripe not connected", missing: "stripe_connection" } : { state: "none", text: "None", missing: null };
  if (!cards.stripeReady) return { state: "unfinished", text: "Stripe not finished", missing: "stripe" };
  if (!cards.acceptedDeal) return { state: "unfinished", text: "Deal not accepted", missing: "deal" };
  return { state: "on", text: "Stripe ready", missing: null };
}

/**
 * The one thing about a shop that matters most, for a list and for Search:
 * suspended, then cards that are not finished, then no order yet. Without its
 * figures it says nothing about orders.
 */
export function shopMark(shop: Pick<Shop, "status" | "cards">, usage?: Pick<Usage, "ordersEver"> | null): Mark {
  if (shop.status === "closed") return { text: "Suspended", tone: "bad" };
  if (shop.status === "demo") return { text: "Demo", tone: "none" };
  if (cardsOf(shop.cards).state === "unfinished") return { text: "Cards not finished", tone: "warn" };
  if (usage?.ordersEver === 0) return { text: "No order yet", tone: "warn" };
  return { text: "Active", tone: "ok" };
}

/**
 * Whether to ask the running shop what it does now (`getShopNow`). Never for a
 * suspended one: the question would start it, and the answer is its owner's own
 * switch, which still says open while no customer can order.
 */
export function askNow(shop: Pick<Shop, "status">): boolean {
  return shop.status !== "closed";
}

const LONDON_HOUR = new Intl.DateTimeFormat("en-GB", { weekday: "short", hour: "2-digit", hourCycle: "h23", timeZone: "Europe/London" });

/** Friday and Saturday, five to ten in the evening: when takeaways are at their busiest. What stops a shop then says so first. */
export function shopsAreBusy(now: number = Date.now()): boolean {
  const parts = LONDON_HOUR.formatToParts(now);
  const said = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const hour = Number(said("hour"));
  return ["Fri", "Sat"].includes(said("weekday")) && hour >= 17 && hour < 22;
}

/** The first line of a question that would stop a shop at such a time. */
export const BUSY_WORDS = "It is a busy evening: shops are likely to be serving now.";

/**
 * An address name made of a shop's name: "Lotus Kitchen" is lotus-kitchen.
 * Empty when nothing usable is left, as with a name in Chinese. The cloud
 * checks it: 3 to 40 lowercase letters, digits or hyphens.
 */
export function addressNameOf(name: string): string {
  const made = name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return made.length >= 3 ? made : "";
}
