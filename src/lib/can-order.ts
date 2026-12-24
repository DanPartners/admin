import type { Activity, Deal, DomainRequest, OneShop, Shop, ShopNow, Terms } from "./api";
import { ago, dayOrClock, dealText, domainFoundWords, listed, londonDay, shortDay, type Mark, type Tone } from "./format";
import { domainItems, inboxPath, isDans, onPro } from "./inbox";
import { askNow, bare, cardsOf, orderingPage } from "./shop";

/*
 * Can customers order? (DAN-227) One answer for a shop, with the reason, who
 * can put it right and what to tell them on the phone. It never says a plain
 * yes: it names what Dan cannot see. While a part is unread or could not be
 * read there is no all clear, because a false one is the worst it could do.
 */

/** A part of the page: undefined while it is being read, or the fault instead. */
export type Part<T> = { data: T | undefined; problem: string | null };

export type ShopParts = {
  shop: OneShop;
  /** Never asked for a suspended shop. */
  now: Part<ShopNow>;
  /** Somebody is signed in to its dashboard. Undefined when that is not known. */
  signedIn: boolean | undefined;
  /** Null when it has had no order. Undefined when that is not known. */
  lastOrderAt?: string | null;
  terms: Part<Terms | null>;
  domains: Part<DomainRequest[]>;
  /** Dan's log, for the day of a suspension. */
  activity: Activity[] | undefined;
};

export type CanOrder = {
  /**
   * - `suspended`: Dan stopped it. `closed`: its owner's own switch is off, or
   *   the cloud switched it off. `unknown`: the shop could not be read.
   * - `reading`: not every part has answered. `partly`: one could not be read.
   * - `clear`: nothing that Dan can see is in the way.
   */
  answer: "reading" | "suspended" | "closed" | "unknown" | "partly" | "clear";
  tone: Tone;
  words: string;
  /** What to tell the owner, why it is not known, or what Dan cannot see. */
  tell: string | null;
  lines: InTheWay[];
};

/** Something that is not as it should be, with what to tell the owner and one button at the most. */
export type InTheWay = { key: string; what: string; tell: string | null; go: { label: string; href: string } | null };

const UNSEEN = "Dan cannot see whether items are published, which ways to order are on, the printer, or the shop's own internet.";

export function canOrder(parts: ShopParts, now: number = Date.now()): CanOrder {
  return { ...answerOf(parts, now), lines: parts.shop.status === "closed" ? [] : linesOf(parts) };
}

function answerOf({ shop, now: shopNow, signedIn, lastOrderAt, terms, domains, activity }: ShopParts, now: number): Omit<CanOrder, "lines"> {
  if (shop.status === "closed") {
    const stopped = activity && lastLine(activity, shop, "closed_shop")?.at;
    return {
      answer: "suspended",
      tone: "bad",
      words: stopped ? `No. You suspended it ${atOrOn(stopped, now)}.` : "No. It is suspended.",
      tell: "Its owner cannot sign in either. Once it is restored, tell them to sign in, press Open the shop and leave that screen on.",
    };
  }
  if (shopNow.data === undefined && !shopNow.problem) return { answer: "reading", tone: "none", words: "Reading the shop…", tell: null };
  const opening = shopNow.data?.opening;
  if (!shopNow.data || !opening) {
    return { answer: "unknown", tone: "warn", words: "Not known: the shop could not be read.", tell: shopNow.problem ?? "Dan's cloud answers, but it could not open this shop." };
  }

  if (!opening.open) {
    const since = opening.since ? ` ${atOrOn(opening.since, now)}` : "";
    return {
      answer: "closed",
      tone: "bad",
      words: opening.reason === "no_dashboard" ? `No. It closed by itself${since}, because no dashboard was open for five minutes.` : `No. Its owner closed it${since}.`,
      tell: shopNow.data.dashboardOpen
        ? "A dashboard is open there now. Tell the owner to press Open the shop on that screen."
        : `Tell the owner to sign in, press Open the shop and leave that screen on.${signedIn === false ? " Nobody is signed in there: if the password is lost, send a reset link." : ""}`,
    };
  }

  const others = [
    { name: "its own domains", part: domains },
    { name: "the terms in force", part: terms },
  ];
  if (others.some(({ part }) => part.data === undefined && !part.problem)) return { answer: "reading", tone: "none", words: "The shop is open. Reading the rest…", tell: null };
  const failed = [shopNow.problem ? "the shop, a moment ago" : "", ...others.map(({ name, part }) => (part.problem ? name : ""))].filter(Boolean);
  if (failed.length > 0) return { answer: "partly", tone: "warn", words: "The shop is open, but Dan could not read everything.", tell: `Not read: ${listed(failed)}. ${UNSEEN}` };
  const lastOrder = lastOrderAt === undefined ? "" : lastOrderAt ? `Its last order came ${ago(lastOrderAt, now)}. ` : "It has had no order yet. ";
  return { answer: "clear", tone: "ok", words: "Nothing that Dan can see is in the way.", tell: lastOrder + UNSEEN };
}

function linesOf({ shop, now: shopNow, terms, domains }: ShopParts): InTheWay[] {
  const lines: InTheWay[] = [];
  const add = (key: string, what: string, tell: string | null = null, go: InTheWay["go"] = null) => lines.push({ key, what, tell, go });
  // A demo never closes by itself, takes no real cards and accepts no terms.
  if (shop.status === "demo") return lines;

  if (shopNow.data?.opening?.open && !shopNow.data.dashboardOpen) {
    add(
      "no-dashboard",
      "It is open, but no dashboard is open there: it closes by itself within five minutes.",
      "Tell the owner to keep the dashboard open on one screen while the shop serves.",
    );
  }

  const inForce = terms.data;
  const cards = cardsOf(shop.cards);
  if (cards.missing === "deal" && inForce === null) {
    add("no-terms", "Cards are off: no terms are in force, and the owner accepts the deal together with them.", "This one is yours to do, not the owner's.", {
      label: "Terms",
      href: "/terms",
    });
  } else if (cards.missing) {
    const [what, where] = CARDS_WORDS[cards.missing];
    add("cards", `Cards are off: ${what}`, `Tell the owner: ${where} Customers can still order and pay in the shop's other ways.`);
  }

  const page = orderingPage(shop);
  if (shop.plan !== "PRO") {
    const own = [...(shop.subdomain ? [bare(shop.subdomainAddress)] : []), ...shop.domains];
    if (own.length > 0) {
      const [are, back] = own.length === 1 ? ["is", "The address comes back on Dan Pro."] : ["are", "The addresses come back on Dan Pro."];
      add("basic-address", `${listed(own)} ${are} off, because the shop is on Dan Basic.`, page ? `Its ordering page works: ${bare(page)}. ${back}` : back);
    }
  }

  for (const item of domainItems(domains.data ?? [])) {
    const { request, code } = item;
    if (request.shop !== shop.id || (request.status !== "ready" && request.status !== "waiting")) continue;
    const mine = isDans(item);
    const go = { label: mine ? "Connect" : "See it", href: inboxPath({ tab: "domains", show: mine ? "waiting" : "theirs", open: code }) };
    if (!onPro(request)) {
      add(
        `domain-${code}`,
        `${request.domain} is ${request.status === "ready" ? "ready" : "on its way"}, but the shop is on Dan Basic.`,
        `An own domain works only on Dan Pro.${page ? ` Tell the owner: customers order at ${bare(page)}.` : ""}`,
        go,
      );
      continue;
    }
    add(
      `domain-${code}`,
      request.status === "ready" ? `${request.domain} is ready, but not connected yet.` : `${request.domain} waits for the owner's record. ${domainFoundWords(request)}`.trim(),
      mine ? "Add it in Vercel first, then connect it." : request.status === "waiting" ? "Tell the owner: Settings, Domain shows the record to add where they bought the domain." : null,
      go,
    );
  }

  if (inForce && shop.cards.termsAccepted !== inForce.version) {
    add(
      "terms",
      shop.cards.termsAccepted ? `The newest terms (${inForce.version}) are not accepted yet.` : `Dan's terms (${inForce.version}) are not accepted yet.`,
      "The dashboard asks the owner for that when it is next opened, and shows nothing else until they accept.",
    );
  }

  const { ownDeal, acceptedDeal } = shop.cards;
  if (ownDeal && !sameDeal(ownDeal, acceptedDeal)) {
    add("own-deal", `Its own deal waits for the owner's yes: ${dealText(ownDeal)}.`, "Tell the owner: Settings, Account, Dan Plan.");
  }
  return lines;
}

/** What is missing before a shop can take cards, and where its owner does it. */
const CARDS_WORDS = {
  stripe: ["Stripe still needs details from the owner.", "Settings, Integrations, Stripe says what is missing."],
  deal: ["the owner has not accepted Dan's deal.", "Settings, Account, Dan Plan."],
  square: ["Square is connected, but no location is picked.", "Settings, Integrations, Square: pick the location that takes the cards."],
  square_connection: ["the shop chose Square, but Square is not connected.", "Settings, Integrations, Square."],
} as const;

export function sameDeal(a: Deal, b: Deal | null): boolean {
  return b !== null && (["percentBp", "fixedPence", "capPence", "freeCardOrders", "offerOrdersPerMonth", "offerMonths"] as const).every((part) => a[part] === b[part]);
}

/** "at 14:20" today, else "on 23 Dec". */
function atOrOn(at: string, now: number): string {
  return londonDay(at) === londonDay(now) ? `at ${dayOrClock(at, now)}` : `on ${shortDay(at, now)}`;
}

/**
 * The first fact on a shop's page: whether it takes orders, and since when.
 * Undefined while it is being read. A shop that could not be read is not known:
 * never closed, and one that Dan suspended is never Yes.
 */
export function takingOrders(shop: Pick<Shop, "status">, { data, problem }: Part<ShopNow>, now: number = Date.now()): { mark: Mark; since: string | null } | undefined {
  if (!askNow(shop)) return { mark: { text: "No, suspended", tone: "bad" }, since: null };
  if (data === undefined && !problem) return undefined;
  if (!data?.opening) return { mark: { text: "Not known", tone: "warn" }, since: null };
  const { open, since } = data.opening;
  return { mark: open ? { text: "Yes", tone: "ok" } : { text: "No", tone: "bad" }, since: since ? dayOrClock(since, now) : null };
}

/** The newest line of Dan's log that says this was done to the shop. The log has the newest first. */
function lastLine(activity: Activity[], shop: Pick<Shop, "id">, action: string): Activity | undefined {
  return activity.find((line) => line.shop === shop.id && line.action === action);
}

/** Since when it is on its plan, while the log still has that line. Null for one that was never moved, and for one that something else moved since. */
export function planSince(shop: Pick<Shop, "id" | "plan">, activity: Activity[]): string | null {
  const moved = lastLine(activity, shop, "set_plan");
  return moved?.detail.toLowerCase().includes(shop.plan.toLowerCase()) ? moved.at : null;
}
