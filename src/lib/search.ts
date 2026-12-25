import { Globe, UserPlus, type LucideIcon } from "lucide-react";
import type { DemoShop, DomainRequest, Shop, WaitingEntry } from "./api";
import type { Mark } from "./format";
import { domainItems, domainMark, inboxPath, isDans } from "./inbox";
import { matches, matchShop, plain, wantedOf } from "./match";
import { ASK_AI, DAILY, MORE, PROVIDER_KEYS_PATH } from "./nav";
import { personMark, personName, personPath, shopNameGiven, wordsOf } from "./person";
import { kindOf, shopMark, shopPath } from "./shop";

/*
 * Search (DAN-227): any shop, anybody on the way in, a domain under way and
 * the app's own pages, from every page. It only finds and opens. It never
 * finds customers or orders: the admin app does not have them.
 */

/** Something Search can open. */
export type Hit = {
  kind: "shop" | "person" | "domain" | "page" | "invite";
  /** Its page. An invite has none: it is asked at once (`INVITE`). */
  href: string;
  title: string;
  /** What tells two of the same name apart: the address name and the owner's email. */
  detail?: string;
  /** The one thing about it that matters, at the end of the row. */
  mark?: Mark;
  /** A page has its own. */
  icon?: LucideIcon;
  /** An email to invite. */
  email?: string;
};

/** What stands for the page of an invite, which has none. */
export const INVITE = "#invite";

/** How many of one kind are shown. More than that is for the list, or for one more letter. */
export const HITS_SHOWN = 5;

/** How many of the last opened are kept, in this tab's memory only. */
const OPENED_KEPT = 5;

/** The shops that fit, the best first, and the real ones before test shops and demos. */
export function shopHits(shops: Shop[], demos: DemoShop[], typed: string): Hit[] {
  const found = [
    ...shops.map((shop) => ({ hit: shopHit(shop), match: matchShop(shop, typed), place: kindOf(shop) === "real" ? 0 : 1 })),
    ...demos.map((demo) => ({ hit: demoHit(demo), match: matchShop(demo, typed), place: 2 })),
  ];
  return found
    .flatMap(({ hit, match, place }) => (match ? [{ hit, rank: match.rank, place }] : []))
    .sort((a, b) => a.rank - b.rank || a.place - b.place || a.hit.title.localeCompare(b.hit.title, "en-GB"))
    .map(({ hit }) => hit);
}

export function shopHit(shop: Pick<Shop, "id" | "name" | "addressName" | "ownerEmail" | "status" | "test" | "cards">): Hit {
  const mark = shopMark(shop);
  return {
    kind: "shop",
    href: shopPath(shop),
    title: shop.name,
    detail: [shop.addressName, shop.ownerEmail].filter(Boolean).join(" · ") || undefined,
    // That a shop is well needs no word. That it is only a test does.
    mark: mark.tone === "ok" ? (shop.test ? { text: "Test", tone: "none" } : undefined) : mark,
  };
}

export function demoHit(demo: Pick<DemoShop, "id" | "name" | "addressName">): Hit {
  return { kind: "shop", href: shopPath(demo), title: demo.name, detail: demo.addressName ?? undefined, mark: { text: "Demo", tone: "none" } };
}

/** The people that fit: by email, by their shop's name, or by what they wrote. Somebody who has joined opens their shop. */
export function personHits(waitlist: WaitingEntry[], shops: Pick<Shop, "id" | "addressName">[], typed: string, now: number = Date.now()): Hit[] {
  const wanted = plain(wantedOf(typed));
  const rank = (entry: WaitingEntry) => ([entry.email, shopNameGiven(entry)].some((text) => plain(text).startsWith(wanted)) ? 0 : matches(typed, [entry.email, shopNameGiven(entry)]) ? 1 : 2);
  return waitlist
    .filter((entry) => matches(typed, [entry.email, wordsOf(entry.answers)]))
    .map((entry) => ({ hit: personHit(entry, shops, now), rank: rank(entry) }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ hit }) => hit);
}

export function personHit(entry: WaitingEntry, shops: Pick<Shop, "id" | "addressName">[], now: number = Date.now()): Hit {
  const shop = entry.shopId ? (shops.find((one) => one.id === entry.shopId) ?? { id: entry.shopId, addressName: null }) : null;
  const title = personName(entry);
  return { kind: "person", href: shop ? shopPath(shop) : personPath(entry.email), title, detail: title === entry.email ? undefined : entry.email, mark: personMark(entry, now) };
}

/** Own domains that are being connected or taken away. They open in the Inbox. */
export function domainHits(requests: DomainRequest[], typed: string): Hit[] {
  return domainItems(requests)
    .filter(({ request }) => matches(typed, [request.domain, request.shopName, request.addressName]))
    .map((item) => ({
      kind: "domain" as const,
      href: inboxPath({ tab: "domains", show: isDans(item) ? "waiting" : "theirs", open: item.code }),
      title: item.request.domain,
      detail: item.request.shopName,
      mark: domainMark(item.request),
      icon: Globe,
    }));
}

const TABS: { title: string; href: string; also: string; of: string }[] = [
  { title: "Join requests", href: "/inbox?tab=requests", also: "", of: "/inbox" },
  { title: "Domains", href: "/inbox?tab=domains", also: "own domains", of: "/inbox" },
  { title: "Test shops", href: "/shops?show=test", also: "", of: "/shops" },
  { title: "Demo shops", href: "/shops?show=demo", also: "demos", of: "/shops" },
  { title: "Keys for Ask AI", href: PROVIDER_KEYS_PATH, also: "provider keys anthropic claude openai gpt google gemini xai grok openrouter", of: "/ai-keys" },
];

const PAGES: (Hit & { also: string })[] = [...DAILY, ASK_AI, ...MORE].flatMap(({ label, href, icon, also = "" }) => [
  { kind: "page" as const, title: label, href, icon, also },
  ...TABS.filter((tab) => tab.of === href).map((tab) => ({ kind: "page" as const, title: tab.title, href: tab.href, icon: tab.title === "Domains" ? Globe : icon, also: tab.also })),
]);

/** The app's pages and their tabs with these letters in their name, or in the name they had before. All of them for none. */
export function pageHits(typed: string): Hit[] {
  return PAGES.filter((page) => matches(typed, [page.title, page.also])).map(({ kind, title, href, icon }) => ({ kind, title, href, icon }));
}

/** A whole email that nobody has: offer to invite it. That asks with the email filled in, as always. */
export function inviteHit(typed: string, known: (string | null)[]): Hit | null {
  const email = typed.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || known.some((other) => other?.toLowerCase() === email)) return null;
  return { kind: "invite", href: INVITE, title: `Invite ${email}`, detail: "Nobody here has this email.", icon: UserPlus, email };
}

/** The newest first, and nothing twice. */
export function withOpened(list: readonly Hit[], hit: Hit): Hit[] {
  return [hit, ...list.filter((other) => other.href !== hit.href)].slice(0, OPENED_KEPT);
}

/** The row an arrow key goes to: round again at either end. */
export function nextRow(row: number, rows: number, key: string): number {
  if (rows === 0) return 0;
  if (key === "ArrowDown") return (row + 1) % rows;
  if (key === "ArrowUp") return (row - 1 + rows) % rows;
  return row;
}
