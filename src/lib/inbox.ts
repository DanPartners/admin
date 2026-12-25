import { domainSubject, type NamedSubject } from "./ai/subject";
import type { DomainRequest, WaitingEntry } from "./api";
import { ago, clock, domainFoundWords, domainStatusWords, lasting, planWords, shortDay, type Mark } from "./format";
import {
  cameOn,
  hasAsked,
  inviteEnds,
  invitedByDan,
  newest,
  noWords,
  personCode,
  personMark,
  personName,
  personState,
  shopNameGiven,
  shortCode,
  waitsForDan,
  waitsSince,
  wouldLike,
} from "./person";

/*
 * What only Dan can settle, as one list (DAN-227): people who wait for an
 * invite, own domains that are ready to connect, and removed ones that are
 * still in Vercel. The Inbox, its number in the menu and Home all count these
 * and nothing else, so they never disagree. Everything that waits for somebody
 * else is under Their turn, and is in no number.
 */

export type PersonItem = { kind: "person"; code: string; entry: WaitingEntry };
export type DomainItem = {
  kind: "domain";
  code: string;
  request: DomainRequest;
  /** Who has a removed domain on its way again, the same shop or another one: it has to stay in Vercel then. */
  wantedBy: Pick<DomainRequest, "shop" | "shopName"> | null;
};
export type InboxItem = PersonItem | DomainItem;

/** `key` names it for the browser tests. */
export type InboxGroup = { key: string; name: string; items: InboxItem[] };

/** What waits for Dan, or what waits for somebody else. */
export type InboxShow = "waiting" | "theirs";
export type InboxTab = "all" | "requests" | "domains";
export const INBOX_TABS: { tab: InboxTab; name: string }[] = [
  { tab: "all", name: "All" },
  { tab: "requests", name: "Join requests" },
  { tab: "domains", name: "Domains" },
];

export function personItem(entry: WaitingEntry): PersonItem {
  return { kind: "person", code: personCode(entry.email), entry };
}

export function domainItems(requests: DomainRequest[]): DomainItem[] {
  return requests.map((request) => {
    const removed = request.status === "removed";
    // One that was refused is on its way to nobody.
    const isWanted = (other: DomainRequest) => other.domain === request.domain && (other.status === "waiting" || other.status === "ready");
    return {
      kind: "domain",
      // A domain that was removed and added again is here twice.
      code: shortCode(`${request.shop}/${request.domain}${removed ? "/removed" : ""}`),
      request,
      wantedBy: (removed && requests.find(isWanted)) || null,
    };
  });
}

/** Why a removed domain has to stay in Vercel, or null when it can go. */
export function staysFor({ request, wantedBy }: DomainItem): string | null {
  if (!wantedBy) return null;
  return wantedBy.shop === request.shop ? "Its owner has added it again" : `${wantedBy.shopName} has added it`;
}

/** Its owner took it back before it was connected: it is in Vercel only if Dan was early. The cloud looks for the record of a domain only until it is connected. */
export function neverConnected({ status, checkedAt }: Pick<DomainRequest, "status" | "checkedAt">): boolean {
  return status === "removed" && checkedAt !== null;
}

/** Only a shop on Dan Pro can have its own domain: the cloud refuses to connect one for any other. */
export function onPro(request: Pick<DomainRequest, "plan">): boolean {
  return request.plan === "pro";
}

/** An item waits for Dan. */
export function isDans(item: InboxItem): boolean {
  if (item.kind === "person") return waitsForDan(item.entry);
  return item.request.status === "removed" || (item.request.status === "ready" && onPro(item.request));
}

type Lists = { waitlist: WaitingEntry[] | null; domains: DomainRequest[] | null };

/** What waits for Dan, in the order to do it: a shop is waiting for its domain, then people by the longest wait, then what can be taken away. */
export function waitingGroups({ waitlist, domains }: Lists): InboxGroup[] {
  const own = domainItems(domains ?? []).filter(isDans);
  return filled([
    { key: "domains-ready", name: "Ready to connect", items: oldestFirst(own.filter((item) => item.request.status === "ready")) },
    {
      key: "waitlist-asked",
      name: "Asked to join",
      items: (waitlist ?? []).filter(waitsForDan).map(personItem).sort((a, b) => time(waitsSince(a.entry)) - time(waitsSince(b.entry))),
    },
    { key: "domains-removed", name: "To take out of Vercel", items: oldestFirst(own.filter((item) => item.request.status === "removed")) },
  ]);
}

/** What waits for somebody else: invites that have ended come first, because those people are easily forgotten. */
export function theirGroups({ waitlist, domains }: Lists, now: number = Date.now()): InboxGroup[] {
  const people = (waitlist ?? []).map(personItem).sort((a, b) => inviteEnds(a.entry) - inviteEnds(b.entry));
  const inState = (state: string) => people.filter((item) => personState(item.entry, now) === state);
  const own = domainItems(domains ?? []).filter((item) => !isDans(item));
  const domainsIn = (status: string) => oldestFirst(own.filter((item) => item.request.status === status));
  return filled([
    { key: "waitlist-ended", name: "Invite ended", items: inState("ended") },
    { key: "waitlist-invited", name: "Invited", items: inState("invited") },
    { key: "domains-basic", name: "Ready, but on Dan Basic", items: domainsIn("ready") },
    { key: "domains-waiting", name: "Waiting for its record", items: domainsIn("waiting") },
    { key: "domains-refused", name: "Refused", items: domainsIn("refused") },
  ]);
}

/** The groups with only the items that are kept, and without a group that is then empty. */
export function groupsWith(groups: InboxGroup[], isKept: (item: InboxItem) => boolean): InboxGroup[] {
  return filled(groups.map((group) => ({ ...group, items: group.items.filter(isKept) })));
}

/** Whether a tab shows this item. */
export function isOnTab(tab: InboxTab, item: InboxItem): boolean {
  return tab === "all" || (tab === "requests") === (item.kind === "person");
}

/** The groups as one tab shows them. */
export function groupsOn(tab: InboxTab, groups: InboxGroup[]): InboxGroup[] {
  return tab === "all" ? groups : groupsWith(groups, (item) => isOnTab(tab, item));
}

export function itemsOf(groups: InboxGroup[]): InboxItem[] {
  return groups.flatMap((group) => group.items);
}

/** How many of each kind, for the tabs and for Home. */
export function countsOf(items: InboxItem[]): Record<InboxTab, number> {
  const requests = items.filter((item) => item.kind === "person").length;
  return { all: items.length, requests, domains: items.length - requests };
}

/** The number in the menu. Null until both lists are read: a number that is too small would be believed. */
export function waitingNumber(lists: Lists): number | null {
  return lists.waitlist && lists.domains ? itemsOf(waitingGroups(lists)).length : null;
}

/** The longest that somebody has waited: "12 days". A domain is left out, because the cloud knows only when it was added. */
export function longestWait(items: InboxItem[], now: number = Date.now()): string | null {
  const since = items.flatMap((item) => (item.kind === "person" ? [time(waitsSince(item.entry))] : []));
  return since.length > 0 ? lasting(Math.min(...since), now) : null;
}

/** The line under the page's name: "7 waiting, the longest for 12 days". Empty when there is nothing. */
export function sumWords(items: InboxItem[], show: InboxShow, now: number = Date.now()): string {
  if (items.length === 0) return "";
  const many = items.length.toLocaleString("en-GB");
  if (show === "theirs") return `${many} ${items.length === 1 ? "waits" : "wait"} for somebody else`;
  const long = longestWait(items, now);
  if (!long) return `${many} waiting`;
  return items.length === 1 ? `1 waiting, for ${long}` : `${many} waiting, the longest for ${long}`;
}

/** The number in a small badge. The whole number is read out beside it. */
export function badgeText(count: number): string {
  return count > 99 ? "99+" : String(count);
}

// ------------------------------------------------------- what an item says

/** What it is about: a shop's name, an email or a domain. */
export function itemTitle(item: InboxItem): string {
  return item.kind === "person" ? personName(item.entry) : item.request.domain;
}

/** What Ask AI is told is open: a person by their code, never by their email. */
export function itemSubject(item: InboxItem): NamedSubject {
  const name = itemTitle(item);
  return item.kind === "person" ? { kind: "person", id: item.code, name } : { ...domainSubject(item.request.shop, item.request.domain), name };
}

/** What it is, for its tag. Somebody whom Dan invited by hand has asked for nothing. */
export function itemTag(item: InboxItem): string {
  if (item.kind === "domain") return "Domain";
  if (invitedByDan(item.entry)) return "Invited by Dan";
  return hasAsked(item.entry) ? "Join request" : "On the list";
}

/** What stands beside that: the kind of shop they have, or the shop whose domain it is. Empty when they did not say. */
export function itemAbout(item: InboxItem): string {
  return item.kind === "person" ? newest(item.entry, "shopType") : item.request.shopName;
}

/**
 * Its state in a word or two, for the end of a row, or null when the group's
 * name has said it. `longest` is the one person who has waited the longest.
 */
export function itemMark(item: InboxItem, longest: InboxItem | null, now: number = Date.now()): Mark | null {
  if (item.kind === "person") {
    const state = personState(item.entry, now);
    if (state === "again") return { text: "Asked again", tone: "warn" };
    if (state === "waiting") return item === longest ? { text: "Waiting longest", tone: "warn" } : null;
    // "Ended 18 Dec": that it is about an invite is over it already, and the name needs the room.
    const { text, tone } = personMark(item.entry, now);
    return { text: text.replace(/^Invite e/, "E"), tone };
  }
  switch (item.request.status) {
    case "ready":
      return onPro(item.request) ? { text: "Ready", tone: "ok" } : domainMark(item.request);
    case "removed":
      return { text: "Removed", tone: "none" };
    case "refused":
      return { text: "Refused", tone: "bad" };
    default:
      return null;
  }
}

/** A domain's state in full, with the one thing that keeps a ready one from being connected. */
export function domainMark(request: DomainRequest): Mark {
  return request.status === "ready" && !onPro(request) ? { text: `On ${planWords("BASIC")}`, tone: "warn" } : domainStatusWords(request.status);
}

/** Who has waited the longest. Only when somebody else waits too: alone, it says nothing. */
export function longestOf(items: InboxItem[]): PersonItem | null {
  const people = items.filter((item) => item.kind === "person" && waitsForDan(item.entry)) as PersonItem[];
  if (people.length < 2) return null;
  return people.reduce((first, one) => (time(waitsSince(one.entry)) < time(waitsSince(first.entry)) ? one : first));
}

/** Since when, for a row: "3 days ago", and for a domain only the day it was added, because the cloud knows no more. */
export function itemSince(item: InboxItem, now: number = Date.now()): string {
  if (item.kind === "person") return waitsForDan(item.entry) ? ago(waitsSince(item.entry), now) : `invited ${shortDay(item.entry.invitedAt, now)}`;
  const { status, removedAt, requestedAt } = item.request;
  return status === "removed" && removedAt ? ago(removedAt, now) : `added ${shortDay(requestedAt, now)}`;
}

/** Its first words: what they wrote, or what to do. */
export function itemWords(item: InboxItem, now: number = Date.now()): string {
  if (item.kind === "person") {
    const { entry } = item;
    if (personState(entry, now) === "ended") return "Send it again, or take them off the list.";
    const wrote = newest(entry, "message") || [newest(entry, "pos"), wouldLike(entry).join(", ")].filter(Boolean).join(". ");
    if (wrote) return wrote;
    if (entry.answers.length === 0) return noWords(entry);
    // Without a shop's name the email is over it already.
    return shopNameGiven(entry) ? entry.email : "They wrote no message.";
  }
  const { request } = item;
  const why = staysFor(item);
  switch (request.status) {
    case "ready":
      return onPro(request) ? "Its record points at Dan: add it in Vercel, then connect it." : "Its shop is on Dan Basic. Once it is on Dan Pro, this one is yours to connect.";
    case "removed":
      if (why) return `${why}: leave it in Vercel.`;
      return neverConnected(request) ? "If you had added it in Vercel, take it out there. Then mark it done." : "Take it out of Vercel, then mark it done.";
    case "refused":
      return request.reason ?? "";
    default:
      return domainFoundWords(request);
  }
}

/** What became of an item that has left the list though nothing was done with it here. `lists` is what the cloud says now. */
export function becameWords(was: InboxItem, { waitlist, domains }: Lists): string {
  const done = `Already done: ${itemTitle(was)}.`;
  if (was.kind === "person") {
    const entry = waitlist?.find((one) => one.email === was.entry.email);
    return entry?.shopId ? `${itemTitle(was)} has a shop now.` : done;
  }
  const { shop, domain, status } = was.request;
  if (status === "removed") return done;
  const now = (domains ?? []).filter((one) => one.shop === shop && one.domain === domain);
  const live = now.find((one) => one.status !== "removed");
  if (live?.status === "waiting") return `${domain} waits for its record again.`;
  if (live?.status === "ready" && !onPro(live)) return `${domain} cannot be connected now: ${live.shopName} is on Dan Basic.`;
  return !live && now.length > 0 ? `The owner of ${domain} has removed it.` : done;
}

// ------------------------------------------------------- an open item

/** Beside the tag of an open one: "Restaurant · asked 23 Dec, 11:02". The cloud knows only the day a domain was added. */
export function itemTop(item: InboxItem, now: number = Date.now()): string {
  if (item.kind === "domain") return itemSince(item, now);
  const { askedAt, askedAgainAt, invitedAt } = item.entry;
  const [what, at] = askedAgainAt ? ["asked again", askedAgainAt] : invitedAt ? ["invited", invitedAt] : ["asked", askedAt];
  return [itemAbout(item), `${what} ${shortDay(at, now)}, ${clock(at)}`].filter(Boolean).join(" · ");
}

/** A step on somebody's way to a shop. `isAhead`: it is still to come. `isShop`: the shop they made, for its link. */
export type WayStep = { text: string; at: string | number | null; isAhead?: boolean; isShop?: boolean };

/** The way so far, first things first: asked, invited, when the invite ends, asked again, and the shop. */
export function personWay(entry: WaitingEntry, now: number = Date.now()): WayStep[] {
  // As a list says it, without the day at its end: the step has its time beside it.
  const way: WayStep[] = [{ text: cameOn(entry, now).replace(` ${shortDay(entry.askedAt, now)}`, ""), at: entry.askedAt }];
  if (!entry.invitedAt) return way;
  if (!invitedByDan(entry)) way.push({ text: "Invited", at: entry.invitedAt });
  if (entry.shopId) return [...way, { text: "Has a shop", at: null, isShop: true }];
  if (entry.shopRemoved) way.push({ text: "Had a shop, removed", at: null });
  const later: { text: string; at: number; isAhead?: boolean }[] = [];
  if (entry.askedAgainAt) later.push({ text: "Asked again", at: time(entry.askedAgainAt) });
  // Somebody who has had a shop has used theirs.
  const ends = inviteEnds(entry);
  if (!entry.shopRemoved) later.push(ends > now ? { text: "The invite ends", at: ends, isAhead: true } : { text: "The invite ended", at: ends });
  return [...way, ...later.sort((a, b) => a.at - b.at)];
}

/** A mail to them in Dan's own email app. What a stranger typed as an address must not be read as another part of the link. */
export function mailLink(email: string): string {
  return `mailto:${encodeURIComponent(email).replace("%40", "@")}`;
}

type DomainRecord = Pick<DomainRequest, "domain" | "recordType" | "recordName" | "recordValue" | "provider">;

/** The domain itself has the name "@", which not every DNS company takes. */
const isRoot = (record: Pick<DomainRequest, "recordName">) => record.recordName === "@";

/** The record as a message for the shop's owner, in the words of their own dashboard (its src/lib/i18n.ts). */
export function recordForOwner(record: DomainRecord): string {
  const { domain, recordType, recordName, recordValue, provider } = record;
  return [
    `To connect ${domain} to your shop, add this record ${provider ? `at ${provider}` : "where your domain's DNS is managed"}:`,
    "",
    `Type: ${recordType}`,
    `Name: ${recordName}`,
    `Value: ${recordValue}`,
    "",
    isRoot(record)
      ? "@ means the domain itself. If your DNS company does not take @, leave the name empty."
      : `If your DNS company asks for the full name, use ${domain}.`,
    "Remove any other A, AAAA or CNAME record with the same name.",
    ...(provider === "Cloudflare" ? ["In Cloudflare, set Proxy status to DNS only (grey cloud)."] : []),
  ].join("\n");
}

/** Why the cloud does not see the record though the owner has added it, in words for the phone. */
export function recordCauses(record: DomainRecord): string[] {
  const { domain, recordName, provider } = record;
  return [
    isRoot(record)
      ? "The DNS company does not take @ as the name. Then the name is left empty."
      : `The DNS company wants the full name: ${domain}, and not only ${recordName}.`,
    "An old A, AAAA or CNAME record has the same name. It has to go.",
    // Only the company that runs the DNS can have it on.
    ...(provider === null || provider === "Cloudflare" ? ["Cloudflare's proxy is on. The record has to say DNS only (grey cloud)."] : []),
  ];
}

// ------------------------------------------------------- its address

/** What the Inbox shows. All of it is in the address, so that Back and a reload show the same: never an email, and never typed words. */
export type InboxView = { tab: InboxTab; show: InboxShow; open: string | null };

export function parseInboxView(params: Pick<URLSearchParams, "get">): InboxView {
  const tab = params.get("tab");
  const open = params.get("open") ?? "";
  return {
    tab: tab === "requests" || tab === "domains" ? tab : "all",
    show: params.get("show") === "theirs" ? "theirs" : "waiting",
    open: /^[0-9a-z]{1,12}$/.test(open) ? open : null,
  };
}

export function inboxPath({ tab = "all", show = "waiting", open = null }: Partial<InboxView> = {}): string {
  const params = new URLSearchParams();
  if (tab !== "all") params.set("tab", tab);
  if (show !== "waiting") params.set("show", show);
  if (open) params.set("open", open);
  const query = params.toString();
  return query ? `/inbox?${query}` : "/inbox";
}

/** The item before or after this one in the list. Null at either end. */
export function stepFrom(items: InboxItem[], code: string, step: 1 | -1): InboxItem | null {
  const at = items.findIndex((item) => item.code === code);
  return at < 0 ? null : (items[at + step] ?? null);
}

/**
 * What opens once this one is settled: the next, or the one before when it was
 * the last. `items` is the list as it was with it, and `left` what is in it now.
 */
export function afterSettling(items: InboxItem[], code: string, left: InboxItem[] = items): InboxItem | null {
  const at = items.findIndex((item) => item.code === code);
  if (at < 0) return null;
  const isLeft = (item: InboxItem) => left.some((other) => other.code === item.code);
  return items.slice(at + 1).find(isLeft) ?? items.slice(0, at).findLast(isLeft) ?? null;
}

/**
 * Whether an item is still in the list after this was done with it (`Action.id`):
 * an invite that is sent again, or a domain that was waiting and is now refused,
 * is still somebody else's turn.
 */
export function staysAfter(show: InboxShow, action: string): boolean {
  return show === "theirs" && (action === "invite" || action === "refuse-domain");
}

function filled(groups: InboxGroup[]): InboxGroup[] {
  return groups.filter((group) => group.items.length > 0);
}

function time(at: string): number {
  return Date.parse(at) || 0;
}

function oldestFirst(items: DomainItem[]): DomainItem[] {
  const since = ({ request }: DomainItem) => time(request.removedAt ?? request.requestedAt);
  return [...items].sort((a, b) => since(a) - since(b));
}
