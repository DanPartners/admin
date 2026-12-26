import { ACTIVITY_LINES, type Activity, type Shop } from "./api";
import { actionWords, DAY_MS, detailWords, londonDay, when } from "./format";
import { matches } from "./match";

/*
 * The log of everything done in Dan's admin (DAN-227). What the page shows of
 * it is in its address, so that Back undoes a filter. What is typed is not: it
 * can be an email.
 */

/** Signing in has a tab of its own, so that it does not hide the rest. */
export type LogTab = "changes" | "sign-ins";
/** What was done, in kinds. `other` is for an action that the app does not know yet. */
export type What = "shops" | "links" | "cards" | "people" | "domains" | "menus" | "demos" | "terms" | "keys" | "other";
/** Who did it. `dan` is anybody who signed in here: the line itself says with which email. */
export type Who = "dan" | "key" | "cloud";

export type LogView = { tab: LogTab; what: What | null; who: Who | null };

export const LOG_VIEW: LogView = { tab: "changes", what: null, who: null };

const SIGN_INS = ["signed_in", "signed_out_everywhere"];

const WHAT: { value: What; label: string; actions: string[] }[] = [
  {
    value: "shops",
    label: "Shops and plans",
    actions: ["closed_shop", "reopened_shop", "set_plan", "made_test_shop", "removed_shop", "made_orders_file", "activated_shop_server", "deactivated_shop_server", "rotated_key"],
  },
  { value: "links", label: "Reset and support links", actions: ["reset_link", "opened_support"] },
  { value: "cards", label: "Deals, cards and Uber", actions: ["set_deal", "reset_stripe", "reset_square", "reset_uber"] },
  { value: "people", label: "Invites and the waiting list", actions: ["invited", "removed_from_waitlist"] },
  { value: "domains", label: "Own domains", actions: ["approved_domain", "refused_domain", "cleared_domain"] },
  { value: "menus", label: "Menu drafts", actions: ["menu_draft", "menu_names_draft"] },
  { value: "demos", label: "Demo shops", actions: ["created_demo", "removed_demo", "demo_subdomain", "remade_demos"] },
  { value: "terms", label: "Terms", actions: ["published_terms", "withdrew_terms"] },
  {
    value: "keys",
    label: "AI keys",
    actions: ["made_ai_key", "revoked_ai_key", "added_provider_key", "edited_provider_key", "replaced_provider_key", "default_provider_key", "removed_provider_key"],
  },
];

export const WHO_OPTIONS: { value: Who; label: string }[] = [
  { value: "dan", label: "Dan" },
  { value: "key", label: "An AI key" },
  { value: "cloud", label: "The cloud" },
];

export function tabOf({ action }: Pick<Activity, "action">): LogTab {
  return SIGN_INS.includes(action) ? "sign-ins" : "changes";
}

export function whatOf({ action }: Pick<Activity, "action">): What {
  return WHAT.find(({ actions }) => actions.includes(action))?.value ?? "other";
}

/** The cloud writes an email, `AI key <name>, made by <email>`, or its own name. */
export function whoOf({ email }: Pick<Activity, "email">): Who {
  return email === "the Dan cloud" ? "cloud" : email.startsWith("AI key ") ? "key" : "dan";
}

/** What can be chosen under What. The last one is there only while the log has such a line. */
export function whatOptions(activity: Activity[]): { value: What; label: string }[] {
  const hasOther = activity.some((entry) => tabOf(entry) === "changes" && whatOf(entry) === "other");
  return [...WHAT.map(({ value, label }) => ({ value, label })), ...(hasOther ? [{ value: "other" as const, label: "Something else" }] : [])];
}

function one<T extends string>(allowed: readonly T[], value: string | null): T | null {
  return allowed.find((known) => known === value) ?? null;
}

/** What an address asks for. A sign-in has no kind, and it is always Dan's: there is nothing to filter. */
export function parseLogView(params: Pick<URLSearchParams, "get">): LogView {
  if (params.get("tab") === "sign-ins") return { ...LOG_VIEW, tab: "sign-ins" };
  return { tab: "changes", what: one([...WHAT.map(({ value }) => value), "other"], params.get("what")), who: one(["dan", "key", "cloud"], params.get("who")) };
}

export function logPath(view: Partial<LogView> = {}): string {
  const { tab, what, who } = { ...LOG_VIEW, ...view };
  const params = new URLSearchParams();
  if (tab !== LOG_VIEW.tab) params.set("tab", tab);
  else {
    if (what) params.set("what", what);
    if (who) params.set("who", who);
  }
  const query = params.toString();
  return query ? `/activity?${query}` : "/activity";
}

/** What a shop or a demo needs for a line to name it and to lead to it. */
export type Place = Pick<Shop, "id" | "name" | "addressName">;

export type LogLine = {
  entry: Activity;
  /** Names the line, as the cloud gives it no id: the same one when the log is read again. */
  key: string;
  /** What was done. */
  words: string;
  /** The shop it was done to, while that is still there. */
  shop: Place | null;
  /** What that shop is called, also when it has gone. */
  name: string | null;
  /** The rest of what the cloud noted. */
  detail: string;
};

/**
 * The log in words. A shop is found by its id: its address name can belong to
 * another shop by now. One that has gone is named as it was when it was removed.
 */
export function logLines(activity: Activity[], places: Place[]): LogLine[] {
  const there = new Map(places.map((place) => [place.id, place]));
  const gone = goneNames(activity);
  const keys = new Map<string, number>();
  return activity.map((entry) => {
    const shop = there.get(entry.shop ?? "") ?? null;
    const name = entry.shop ? (shop?.name ?? gone.get(entry.shop) ?? `Shop ${entry.shop}`) : null;
    const key = `${entry.at} ${entry.action} ${entry.shop ?? ""}`;
    const turn = (keys.get(key) ?? 0) + 1;
    keys.set(key, turn);
    return { entry, key: turn === 1 ? key : `${key} ${turn}`, words: actionWords(entry.action), shop, name, detail: noteOf(entry, name) };
  });
}

/** Removing a shop writes its name down: "Old Mill Café at old-mill-cafe". */
function goneNames(activity: Activity[]): Map<string, string> {
  return new Map(
    activity.flatMap(({ action, shop, detail }) => {
      const name = action === "removed_shop" || action === "removed_demo" ? /^(.+) at \S+$/.exec(detail)?.[1] : undefined;
      return shop && name ? [[shop, name] as const] : [];
    }),
  );
}

function noteOf(entry: Activity, name: string | null): string {
  // An address that has left the list has left the log too (DAN-250).
  if (entry.action === "invited" && !entry.detail) return "somebody who has since left the list";
  const detail = detailWords(entry);
  // The line says the name already.
  return name && detail.startsWith(`${name} at `) ? detail.slice(name.length + 1) : detail;
}

/** The lines of the view that fit what was typed. */
export function shownLines(lines: LogLine[], { tab, what, who }: LogView, typed: string): LogLine[] {
  return lines.filter(
    ({ entry, words, name, shop, detail }) =>
      tabOf(entry) === tab &&
      (what === null || whatOf(entry) === what) &&
      (who === null || whoOf(entry) === who) &&
      matches(typed, [words, name, shop?.addressName, detail, entry.email, entry.shop]),
  );
}

export type LogDay = { day: string; words: string; lines: LogLine[] };

/** The lines under the days they were written on, which are London's. */
export function daysOf(lines: LogLine[], now: number = Date.now()): LogDay[] {
  const today = londonDay(now);
  const days: LogDay[] = [];
  for (const line of lines) {
    const day = londonDay(line.entry.at);
    const last = days.at(-1);
    if (last?.day === day) last.lines.push(line);
    else days.push({ day, words: dayWords(day, today), lines: [line] });
  }
  return days;
}

const WEEKDAY = new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" });
const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

/** "Today", "Yesterday", "Tuesday 22 December", and with its year when that is another one. Both are days such as 2026-12-24. */
export function dayWords(day: string, today: string): string {
  if (day === today) return "Today";
  const at = Date.parse(day);
  if (Number.isNaN(at)) return day;
  if (at === Date.parse(today) - DAY_MS) return "Yesterday";
  const year = day.slice(0, 4);
  return `${WEEKDAY.format(at)} ${DATE.format(at)}${year === today.slice(0, 4) ? "" : ` ${year}`}`;
}

/** How far back the list goes. The cloud gives its newest lines and no more. */
export function reachWords(activity: Activity[]): string | null {
  const oldest = activity.at(-1);
  if (!oldest) return null;
  return activity.length < ACTIVITY_LINES
    ? `That is all of the log. It begins on ${when(oldest.at)}.`
    : `The last ${ACTIVITY_LINES} lines of the log, changes and sign-ins together, back to ${when(oldest.at)}.`;
}
