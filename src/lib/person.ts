import type { Shop, WaitingAnswers, WaitingEntry } from "./api";
import { clock, DAY_MS, lasting, shortDay, type Mark } from "./format";
import { matches, plain } from "./match";
import { kindOf, shopPath } from "./shop";

/*
 * Somebody who asked to join, was invited or has a shop (DAN-227). Never a
 * customer. The cloud says who has a shop now and who sent the form again; this
 * puts a name to each state, the same in the Inbox, People, Home and Search.
 */

/** An invite works for 14 days: the cloud's own rule. */
export const INVITE_DAYS = 14;

/**
 * - `waiting`: no invite yet. `again`: they sent the form again after one, and
 *   have no shop (DAN-268). Both wait for Dan.
 * - `invited`: the invite still works. `ended`: it does not. Their turn.
 * - `joined`: they have a shop. `removed`: they had one, it was removed for
 *   good, and they have not asked since.
 */
export type PersonState = "waiting" | "again" | "invited" | "ended" | "joined" | "removed";

export function personState(entry: WaitingEntry, now: number = Date.now()): PersonState {
  if (entry.shopId) return "joined";
  if (entry.askedAgainAt) return "again";
  if (!entry.invitedAt) return "waiting";
  if (entry.shopRemoved) return "removed";
  return inviteEnds(entry) > now ? "invited" : "ended";
}

/** They wait for an invite from Dan. */
export function waitsForDan(entry: WaitingEntry): boolean {
  return !entry.shopId && (!entry.invitedAt || entry.askedAgainAt !== null);
}

/** Since when they wait: the day they asked, or the day they asked again. */
export function waitsSince(entry: WaitingEntry): string {
  return entry.askedAgainAt ?? entry.askedAt;
}

/** When the invite stops working, in ms. Works for 14 days from the newest one. */
export function inviteEnds(entry: Pick<WaitingEntry, "invitedAt">): number {
  return entry.invitedAt ? Date.parse(entry.invitedAt) + INVITE_DAYS * DAY_MS : 0;
}

/** Dan invited them by hand: they never sent the form. */
export function invitedByDan(entry: WaitingEntry): boolean {
  return entry.invitedAt !== null && !entry.lastSentAt && entry.answers.length === 0 && entry.askedAt === entry.invitedAt;
}

/** They sent the form. Of an invited one from before the form's time was kept nobody can say it. */
export function hasAsked(entry: WaitingEntry): boolean {
  return !entry.invitedAt || entry.lastSentAt !== null || entry.answers.length > 0;
}

/** How they came on the list: "Asked 3 Dec", "Invited by Dan", or only since when they are on it. */
export function cameOn(entry: WaitingEntry, now: number = Date.now()): string {
  if (invitedByDan(entry)) return "Invited by Dan";
  return `${hasAsked(entry) ? "Asked" : "On the list since"} ${shortDay(entry.askedAt, now)}`;
}

/** Their state in a few words, for a row: "Waiting 3 days", "Invite ends in 9 days". */
export function personMark(entry: WaitingEntry, now: number = Date.now()): Mark {
  switch (personState(entry, now)) {
    case "waiting":
      return { text: `Waiting ${lasting(entry.askedAt, now)}`, tone: "warn" };
    case "again":
      return { text: `Asked again ${shortDay(entry.askedAgainAt, now)}`, tone: "warn" };
    case "invited": {
      // One that was just sent is newer than the page's own time, which moves on every half minute.
      const days = Math.min(INVITE_DAYS, Math.ceil((inviteEnds(entry) - now) / DAY_MS));
      return { text: days === 1 ? "Invite ends within a day" : `Invite ends in ${days} days`, tone: "none" };
    }
    case "ended":
      return { text: `Invite ended ${shortDay(inviteEnds(entry), now)}`, tone: "warn" };
    case "joined":
      return { text: "Joined", tone: "ok" };
    case "removed":
      return { text: "Had a shop, removed", tone: "none" };
  }
}

/** Their shop's name as they gave it, from the newest answer that has one. */
export function shopNameGiven(entry: Pick<WaitingEntry, "answers">): string {
  return newest(entry, "shopName");
}

/** What they are called in a list: their shop, or the email when they gave none. */
export function personName(entry: Pick<WaitingEntry, "answers" | "email">): string {
  return shopNameGiven(entry) || entry.email;
}

/** The newest answer they gave to one question. */
export function newest(entry: Pick<WaitingEntry, "answers">, question: "shopType" | "shopName" | "pos" | "heardFrom" | "message"): string {
  return entry.answers.map((one) => one[question].trim()).find(Boolean) ?? "";
}

/** The services they would like, from the newest answer that names any. */
export function wouldLike(entry: Pick<WaitingEntry, "answers">): string[] {
  return entry.answers.find((one) => one.services.length > 0)?.services ?? [];
}

/** Everything they wrote, for the field over the list. */
export function wordsOf(answers: WaitingAnswers[]): string {
  return answers.flatMap((one) => [one.shopName, one.shopType, one.pos, one.message, one.heardFrom, ...one.services]).join(" ");
}

/** What stands in the place of their words when there are none. */
export function noWords(entry: WaitingEntry): string {
  if (invitedByDan(entry)) return "They have not sent the form.";
  return hasAsked(entry) ? "They left only an email." : "Nothing from them is kept.";
}

/** The cloud keeps this many sets of answers of one person (its WAITLIST_ANSWERS_MAX). */
const ANSWERS_KEPT = 3;

/**
 * When they sent the form once more than what they wrote tells of, so that
 * nobody takes the older words for the newest. That time they left only an
 * email, or `isFull`: three sets of answers are there, and the cloud keeps no
 * more. Null for everyone else.
 */
export function formAfterWords({ lastSentAt, answers }: Pick<WaitingEntry, "lastSentAt" | "answers">): { at: string; isFull: boolean } | null {
  // The same form writes both times, a moment apart.
  if (!lastSentAt || answers.length === 0 || Date.parse(lastSentAt) <= Date.parse(answers[0].at) + 1000) return null;
  return { at: lastSentAt, isFull: answers.length >= ANSWERS_KEPT };
}

/**
 * A short code for an address (cyrb53 in base 36, 53 bits): `/people/2k9x…`
 * stands for an email, which must not be in an address, a history or a link
 * somebody passes on. It hides nothing from anyone who has the list.
 */
export function shortCode(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let at = 0; at < text.length; at += 1) {
    const char = text.charCodeAt(at);
    a = Math.imul(a ^ char, 2654435761);
    b = Math.imul(b ^ char, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

export const personCode = (email: string): string => shortCode(email.trim().toLowerCase());
export const personPath = (email: string): string => `/people/${personCode(email)}`;

// ------------------------------------------------------- their own page

/** The shop somebody owns, as far as People says anything of it. */
export type OwnedShop = Pick<Shop, "id" | "name" | "addressName" | "ownerEmail" | "createdAt" | "status" | "test">;

/**
 * What stands first on somebody's own page: where they are, and what comes
 * next. `isDans`: it is for Dan to do something, so it is amber.
 */
export function standingOf(entry: WaitingEntry, shop: OwnedShop | null, now: number = Date.now()): { title: string; say: string; isDans: boolean } {
  /** Of somebody who asked just now there is no time to tell. */
  const waited = (since: string | null) => `, ${lasting(since, now)}`.replace(", a moment", "");
  switch (personState(entry, now)) {
    case "waiting":
      return { title: `Waiting for an invite${waited(entry.askedAt)}`, say: "An invite is your yes: they make their shop with it.", isDans: true };
    case "again":
      return {
        title: `Waiting for a new invite${waited(entry.askedAgainAt)}`,
        say: entry.shopRemoved ? "They had a shop, which was removed for good, and sent the form again." : "They sent the form again after their last invite.",
        isDans: true,
      };
    case "invited":
      return { title: `Invite ends on ${shortDay(inviteEnds(entry), now)}`, say: "They make their shop with the link in it. Send it again if it has not come.", isDans: false };
    case "ended":
      return { title: `Invite ended on ${shortDay(inviteEnds(entry), now)}`, say: "They did not use it. Send a new one, or take them off the list.", isDans: true };
    case "removed":
      return { title: "Had a shop, removed", say: "It was removed for good. With a new invite they can make another.", isDans: false };
    case "joined":
      if (shop?.status === "closed") return { title: "Has a suspended shop", say: "Nobody can order there, and they cannot sign in. You can restore it on its page.", isDans: false };
      if (shop?.test) return { title: "Has a test shop", say: "Somebody with a test shop is not counted among those who have joined.", isDans: false };
      return { title: shop ? `Joined on ${shortDay(shop.createdAt, now)}` : "Joined", say: "Everything else about them is on the page of their shop.", isDans: false };
  }
}

/** Beside the tag over what they wrote: "Restaurant · asked 23 Dec, 11:02". */
export function askedWords(entry: WaitingEntry, now: number = Date.now()): string {
  const came = invitedByDan(entry) ? "" : `${cameOn(entry, now)}, ${clock(entry.askedAt)}`;
  return [newest(entry, "shopType"), came.replace(/^./, (first) => first.toLowerCase())].filter(Boolean).join(" · ");
}

// ------------------------------------------------------- the list

/**
 * Somebody in People. Without an entry they are there as the owner of a shop:
 * an entry goes 12 months after the form was last sent, and a shop stays.
 */
export type Person = { key: string; email: string; entry: WaitingEntry | null; shop: OwnedShop | null };

/** Everybody on the way in or in. The owners of test shops are Dan's own, so they are only here if they are on the list too. */
export function peopleOf(waitlist: WaitingEntry[], shops: OwnedShop[]): Person[] {
  const byId = new Map(shops.map((shop) => [shop.id, shop]));
  const listed = new Set(waitlist.map(({ email }) => email.toLowerCase()));
  return [
    ...waitlist.map((entry): Person => ({ key: personCode(entry.email), email: entry.email, entry, shop: byId.get(entry.shopId ?? "") ?? null })),
    ...shops.flatMap((shop): Person[] =>
      shop.ownerEmail && kindOf(shop) === "real" && !listed.has(shop.ownerEmail.toLowerCase()) ? [{ key: shop.id, email: shop.ownerEmail, entry: null, shop }] : [],
    ),
  ];
}

/** What they are called in the list: their shop as it is called now, else as they wrote it, else their email. */
export function nameOf({ email, entry, shop }: Person): string {
  return shop?.name ?? (entry ? personName(entry) : email);
}

export type PeopleTab = "all" | "waiting" | "invited" | "joined";

/** Their tab beside Everyone. None for somebody whose shop was removed for good, and for the owner of a test shop. */
export function tabOf({ entry, shop }: Person, now: number = Date.now()): Exclude<PeopleTab, "all"> | null {
  if (!entry || entry.shopId) return shop?.test ? null : "joined";
  if (waitsForDan(entry)) return "waiting";
  return personState(entry, now) === "removed" ? null : "invited";
}

export function isOnPeopleTab(tab: PeopleTab, person: Person, now: number = Date.now()): boolean {
  return tab === "all" || tabOf(person, now) === tab;
}

/** Their state for a row. Once their shop is known it says since when they have it, or that Dan has suspended it. */
export function rowMark({ entry, shop }: Person, now: number = Date.now()): Mark {
  if (shop?.test) return { text: "Has a test shop", tone: "none" };
  if (shop?.status === "closed") return { text: "Has a suspended shop", tone: "bad" };
  if (shop) return { text: `Joined ${shortDay(shop.createdAt, now)}`, tone: "ok" };
  return entry ? personMark(entry, now) : { text: "Joined", tone: "ok" };
}

/** Where their row leads: to the shop of somebody who has joined, else to their own page. */
export function rowPath(person: Person, now: number = Date.now()): string {
  const { email, entry, shop } = person;
  if (tabOf(person, now) !== "joined") return personPath(email);
  return shopPath(shop ?? { id: entry?.shopId ?? "", addressName: null });
}

/**
 * A choice on the form of Dan's website, which sends the words of `said` (its
 * src/lib/join.ts). `value` stands for it in an address, because what somebody
 * typed never does.
 */
export type FormChoice = { value: string; label: string; said: string };

const formChoice = (label: string, said: string = label): FormChoice => ({ value: label.toLowerCase().replaceAll(" ", "-"), label, said });

const OTHER_KIND = formChoice("Something else");
export const SHOP_KINDS: FormChoice[] = [...["Takeaway", "Restaurant", "Cafe", "Bakery", "Stall", "Food shop"].map((kind) => formChoice(kind)), OTHER_KIND];

export const WISHES: FormChoice[] = [
  formChoice("Order ahead", "Order ahead for collection"),
  formChoice("At the table", "Order at the table"),
  formChoice("Own delivery", "Delivery by your own driver"),
  formChoice("Kitchen printing"),
  formChoice("Bookings", "Table bookings (Dan Pro)"),
  formChoice("Help setting up", "Help with setting up"),
  formChoice("Not sure yet"),
];

const choiceOf = (choices: FormChoice[], said: string) => choices.find((choice) => plain(choice.said) === plain(said));

/** The kind of shop they have, as one of those. Anybody can send the cloud other words: they are Something else. Null when they did not say. */
export function shopKindOf(entry: WaitingEntry): FormChoice | null {
  const said = newest(entry, "shopType");
  return said ? (choiceOf(SHOP_KINDS, said) ?? OTHER_KIND) : null;
}

/** What they would like from Dan, in short: "Order ahead, at the table, bookings". */
export function wishWords(entry: Pick<WaitingEntry, "answers">): string {
  return wouldLike(entry)
    .map((said) => choiceOf(WISHES, said)?.label.toLowerCase() ?? said)
    .join(", ")
    .replace(/^./u, (first) => first.toUpperCase());
}

/**
 * What the list can be put in order by. `next` is for Everyone: whoever waits
 * for Dan, then the invites, then who has joined. `since` is the day that each
 * came to where they are now, which their state says.
 */
export type PeopleSort = "next" | "since" | "name";
export type PeopleOrder = { sort: PeopleSort; dir: "asc" | "desc" };
export type PeopleView = { tab: PeopleTab; kind: string | null; wish: string | null } & PeopleOrder;

const PEOPLE_TABS: PeopleTab[] = ["all", "waiting", "invited", "joined"];

/** The order of a tab that nobody has put in another: the longest wait first, ended invites first, and the newest shop first. */
function ownOrder(tab: PeopleTab): PeopleOrder {
  return tab === "all" ? { sort: "next", dir: "asc" } : { sort: "since", dir: tab === "joined" ? "desc" : "asc" };
}

/** Which way a list goes when it is first put in that order. */
function startOf(tab: PeopleTab, sort: PeopleSort): "asc" | "desc" {
  const own = ownOrder(tab);
  return sort === own.sort ? own.dir : sort === "name" ? "asc" : "desc";
}

const isKnown = (choices: FormChoice[], value: string | null) => choices.some((choice) => choice.value === value);

/** The list that an address asks for. What it does not know is left out. */
export function parsePeopleView(params: Pick<URLSearchParams, "get">): PeopleView {
  const [tab, kind, wish, sort, dir] = ["tab", "kind", "like", "sort", "dir"].map((name) => params.get(name));
  const known = PEOPLE_TABS.find((one) => one === tab) ?? "all";
  const by = sort === "since" || sort === "name" ? sort : ownOrder(known).sort;
  return {
    tab: known,
    kind: isKnown(SHOP_KINDS, kind) ? kind : null,
    wish: isKnown(WISHES, wish) ? wish : null,
    sort: by,
    dir: dir === "asc" || dir === "desc" ? dir : startOf(known, by),
  };
}

export function peoplePath({ tab, kind, wish, sort, dir }: PeopleView): string {
  const params = new URLSearchParams();
  if (tab !== "all") params.set("tab", tab);
  if (kind) params.set("kind", kind);
  if (wish) params.set("like", wish);
  if (sort !== ownOrder(tab).sort) params.set("sort", sort);
  if (dir !== startOf(tab, sort)) params.set("dir", dir);
  const query = params.toString();
  return query ? `/people?${query}` : "/people";
}

/** The same list on another tab: the filters go along, and an order that Dan chose. */
export function onPeopleTab(view: PeopleView, tab: PeopleTab): PeopleView {
  const own = ownOrder(view.tab);
  const isOwn = view.sort === own.sort && view.dir === own.dir;
  return { ...view, tab, ...(isOwn ? ownOrder(tab) : {}) };
}

function orderWords(tab: PeopleTab, { sort, dir }: PeopleOrder): string {
  if (sort === "name") return dir === "asc" ? "Name, A to Z" : "Name, Z to A";
  if (sort === "next" || (tab === "waiting" && dir === "asc")) return "Waiting longest";
  if (dir === "desc") return "Newest first";
  return tab === "invited" ? "Ended invites first" : "Oldest first";
}

/** What the button over the list offers. The order it is in now is always one of them: a heading of the table turns it round. */
export function peopleOrders({ tab, sort, dir }: PeopleView): (PeopleOrder & { label: string })[] {
  const all: PeopleOrder[] = [ownOrder(tab), { sort: "since", dir: "desc" }, { sort: "since", dir: "asc" }, { sort: "name", dir: "asc" }, { sort, dir }];
  const isSame = (a: PeopleOrder, b: PeopleOrder) => a.sort === b.sort && a.dir === b.dir;
  return all.filter((order, at) => all.findIndex((other) => isSame(order, other)) === at).map((order) => ({ ...order, label: orderWords(tab, order) }));
}

/** Somebody in the list, with what made them fit the words that were typed, when that was not their name or the kind of shop. `isTheirs`: they wrote it. */
export type PersonRow = { person: Person; because: { text: string; isTheirs: boolean } | null };

/** The people of the view that fit what was typed, in its order. */
export function peopleRows(people: Person[], view: PeopleView, typed: string, now: number = Date.now()): PersonRow[] {
  return people
    .filter((person) => isOnPeopleTab(view.tab, person, now) && hasChosen(person, view) && matches(typed, [...textsOf(person), wordsOf(person.entry?.answers ?? [])]))
    .sort(compareBy(view, now))
    .map((person) => ({ person, because: becauseOf(person, typed) }));
}

function hasChosen({ entry }: Person, { kind, wish }: PeopleView): boolean {
  if (kind && (!entry || shopKindOf(entry)?.value !== kind)) return false;
  return !wish || (entry !== null && wouldLike(entry).some((said) => choiceOf(WISHES, said)?.value === wish));
}

const byName = new Intl.Collator("en-GB", { sensitivity: "base", numeric: true });

function compareBy({ sort, dir }: PeopleOrder, now: number): (a: Person, b: Person) => number {
  const turn = dir === "asc" ? 1 : -1;
  if (sort === "name") return (a, b) => turn * byName.compare(nameOf(a), nameOf(b));
  if (sort === "since") return (a, b) => turn * (sinceOf(a) - sinceOf(b));
  const place = (person: Person) => ["waiting", "invited", "joined", null].indexOf(tabOf(person, now));
  // Of those who wait the longest is first, and of those who have joined the newest.
  return (a, b) => place(a) - place(b) || (place(a) < 2 ? 1 : -1) * (sinceOf(a) - sinceOf(b));
}

/** When they came to where they are now: asked, asked again, invited, or made their shop. */
function sinceOf({ entry, shop }: Person): number {
  if (shop || !entry) return Date.parse(shop?.createdAt ?? "");
  return Date.parse(waitsForDan(entry) ? waitsSince(entry) : (entry.invitedAt ?? entry.askedAt));
}

const textsOf = ({ email, shop }: Person) => [shop?.name ?? "", shop?.addressName ?? "", email];

function becauseOf(person: Person, typed: string): PersonRow["because"] {
  const { entry } = person;
  const shown = [nameOf(person), entry ? newest(entry, "shopType") : ""];
  const missing = typed.split(/\s+/).filter((word) => word && !matches(word, shown));
  if (missing.length === 0) return null;
  const wrote = (entry?.answers ?? []).flatMap((said) => [said.shopName, said.shopType, said.pos, ...said.services, said.heardFrom, said.message]);
  const texts = [...textsOf(person).map((text) => ({ text, isTheirs: false })), ...wrote.map((text) => ({ text, isTheirs: true }))];
  // One text with all of the words, or else one with any of them.
  const found = texts.find(({ text }) => matches(missing.join(" "), [text])) ?? texts.find(({ text }) => missing.some((word) => matches(word, [text])));
  const word = found && missing.find((one) => matches(one, [found.text]));
  return word ? { ...found, text: partRound(found.text, word) } : null;
}

/** How many letters of a long text stand before a word that was looked for, and after it. */
const LETTERS_ROUND = 36;

/** A long text, cut to what stands round that word: between two words, or in Chinese, which has no spaces, between two letters. */
function partRound(text: string, word: string): string {
  const letters = Array.from(text.replace(/\s+/g, " "));
  // The shortest beginning of the text that has the word ends with it.
  let [end, most] = [0, letters.length];
  while (end < most) {
    const half = Math.floor((end + most) / 2);
    if (matches(word, [letters.slice(0, half).join("")])) most = half;
    else end = half + 1;
  }
  const [from, to] = [Math.max(0, end - word.length - LETTERS_ROUND), end + LETTERS_ROUND];
  const [before, after] = [letters.slice(from, end).join(""), letters.slice(end, to).join("")];
  return `${from > 0 ? `…${before.replace(/^\S* /, "")}` : before}${to < letters.length ? `${after.replace(/ \S*$/, "")}…` : after}`;
}
