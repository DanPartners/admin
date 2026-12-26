import type { Activity, Deal, DomainRequest, NewTestShop, Shop } from "./api";

/** A state's colour, always beside a word: green is on, amber to keep an eye on, red to act on, and none for the rest. */
export type Tone = "ok" | "warn" | "bad" | "none";
/** A state in a word or two, with its colour. */
export type Mark = { text: string; tone: Tone };

/** Every time and day is London's: the shops' own day, wherever Dan is. */
const LONDON = "Europe/London";
const WHEN = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: LONDON });
const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: LONDON });
const DAY_AND_YEAR = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: LONDON });
const CLOCK = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: LONDON });
/** Sweden writes a day as 2026-12-24. */
const ISO_DAY = new Intl.DateTimeFormat("sv-SE", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: LONDON });

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
export const DAY_MS = 24 * HOUR;

type Moment = string | number | null | undefined;

function said(at: Moment, words: (date: Date) => string): string {
  const date = new Date(at ?? NaN);
  return Number.isNaN(date.getTime()) ? "-" : words(date);
}

/** "27 Nov 2026, 14:02". */
export const when = (at: Moment): string => said(at, (date) => WHEN.format(date));

/** "14:02". */
export const clock = (at: Moment): string => said(at, (date) => CLOCK.format(date));

/** "2026-12-24", the day it is in London then. */
export const londonDay = (at: Moment): string => said(at, (date) => ISO_DAY.format(date));

/** "27 Nov", with its year when that is another one. */
export function shortDay(at: Moment, now: number = Date.now()): string {
  return said(at, (date) => (londonDay(date.getTime()).slice(0, 4) === londonDay(now).slice(0, 4) ? DAY : DAY_AND_YEAR).format(date));
}

/** "14:02" today, else "27 Nov". */
export function dayOrClock(at: Moment, now: number = Date.now()): string {
  return said(at, (date) => (londonDay(date.getTime()) === londonDay(now) ? CLOCK.format(date) : shortDay(date.getTime(), now)));
}

/** "at 14:20" today, else "on 23 Dec". */
export function atOrOn(at: string, now: number = Date.now()): string {
  return londonDay(at) === londonDay(now) ? `at ${dayOrClock(at, now)}` : `on ${shortDay(at, now)}`;
}

/** "3 shops", "1 shop", "1,204 orders". */
export function counted(count: number, one: string, many: string = `${one}s`): string {
  return `${count.toLocaleString("en-GB")} ${count === 1 ? one : many}`;
}

/** How long something has lasted: "5 min", "3 hours", "1 day". Under a minute it is "a moment". */
export function lasting(since: Moment, now: number = Date.now()): string {
  return said(since, (date) => {
    const ms = Math.max(0, now - date.getTime());
    if (ms < MINUTE) return "a moment";
    if (ms < HOUR) return `${Math.floor(ms / MINUTE)} min`;
    if (ms < DAY_MS) return counted(Math.floor(ms / HOUR), "hour");
    return counted(Math.floor(ms / DAY_MS), "day");
  });
}

/** "just now", "5 min ago", "3 hours ago", "2 days ago", and "never" for no time at all. */
export function ago(at: Moment, now: number = Date.now()): string {
  const long = lasting(at, now);
  return long === "-" ? "never" : long === "a moment" ? "just now" : `${long} ago`;
}

/** "a, b and c", or "a, b and 3 more" when there are more than `most`. */
export function listed(names: string[], most: number = names.length): string {
  const shown = names.length > most ? [...names.slice(0, most), `${names.length - most} more`] : names;
  return shown.length < 2 ? shown.join("") : `${shown.slice(0, -1).join(", ")} and ${shown[shown.length - 1]}`;
}

/** An order's number as the shop and its customers see it: #0001, #0023, then #10000 past 9999 (DAN-149). */
export function orderLabel(number: number): string {
  return `#${String(number).padStart(4, "0")}`;
}

export function money(pence: number): string {
  // Thousands are grouped: a month's sales reads as £2,661.61.
  return pence < 100 && pence > 0 ? `${pence}p` : `£${(pence / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/**
 * What Dan reads first before a shop is suspended or removed for good (DAN-211,
 * text 64): the orders nobody at the shop can finish, reject or refund in Dan
 * afterwards. `till` is where the shop takes its cards. Null: none is open.
 */
export function openOrdersWords(open: { count: number; paidOnlinePence: number }, till: string): string | null {
  if (open.count <= 0) return null;
  const one = open.count === 1;
  const them = one ? "it" : "them";
  const paid = open.paidOnlinePence > 0;
  return [
    `${open.count} ${one ? "order is" : "orders are"} still open${paid ? `, ${money(open.paidOnlinePence)} of it paid online` : ""}.`,
    `Ask the shop to finish or reject ${them} first.`,
    ...(paid ? [`After this, the shop can only refund ${them} in ${till === "square" ? "Square" : "Stripe"}.`] : []),
  ].join(" ");
}

/**
 * "0.5% + 10p on each order paid online, at most £1.00; 100 free orders a month
 * for 6 months" (DAN-247). Dan takes the smaller of the two, so "at most £0.00"
 * is no fee at all, and is said so: it can be typed to mean that there is no limit.
 */
export function dealText(deal: Deal | null | undefined): string {
  if (!deal) return "-";
  if (deal.capPence === 0 || (deal.percentBp === 0 && deal.fixedPence === 0)) return "No fee on any order";
  const percent = (deal.percentBp / 100).toFixed(2).replace(/\.?0+$/, "");
  const parts = [`${percent}%${deal.fixedPence > 0 ? ` + ${money(deal.fixedPence)}` : ""} on each order paid online, at most ${money(deal.capPence)}`];
  if (deal.freeCardOrders > 0) parts.push(`first ${deal.freeCardOrders} orders free`);
  if (deal.offerOrdersPerMonth > 0) parts.push(`${deal.offerOrdersPerMonth} free orders a month for ${deal.offerMonths} months`);
  return parts.join("; ");
}

/** "0.5" to 50 basis points; null when not a percent from 0 to 20 with at most two decimals. */
export function basisPoints(text: string): number | null {
  const match = text.trim().replace(/%$/, "").match(/^(\d{1,2})(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  const bp = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return bp <= 2000 ? bp : null;
}

/** "0.10" or "£1" to pence; null when not an amount from £0 to £50. */
export function pence(text: string): number | null {
  const match = text.trim().replace(/^£/, "").match(/^(\d{1,2})(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  const value = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return value <= 5000 ? value : null;
}

export const ACTION_WORDS: Record<string, string> = {
  signed_in: "Signed in",
  signed_out_everywhere: "Signed out everywhere",
  invited: "Invited",
  reset_link: "Made a reset link",
  // The shop server went in DAN-94. Older entries keep their action names and read the same.
  activated_shop_server: "Switched the shop server on",
  deactivated_shop_server: "Withdrew the shop server",
  rotated_key: "Issued a new key",
  set_deal: "Set a deal",
  reset_stripe: "Reset the Stripe connection",
  reset_square: "Reset the Square connection",
  opened_support: "Made a support session link",
  reset_uber: "Reset Uber Direct",
  // Dan's own suspension (DAN-88): not the owner's open and closed. The action names stay, so older entries read the same.
  closed_shop: "Suspended the shop",
  reopened_shop: "Restored the shop",
  published_terms: "Published terms",
  withdrew_terms: "Withdrew terms",
  set_plan: "Changed the plan",
  // Demo shops (DAN-105).
  created_demo: "Made a demo shop",
  removed_demo: "Removed a demo shop",
  // A demo's own <address>.dan.partners (DAN-119, DAN-121): the detail says which and on or off.
  demo_subdomain: "Switched a demo's own address",
  // The admin MCP (DAN-116). A change an AI key made is listed under "AI key <name>, made by <email>".
  remade_demos: "Made the built-in demos again",
  made_ai_key: "Made an AI key",
  revoked_ai_key: "Revoked an AI key",
  // Owners' own domains (DAN-123): the detail names the domain, and Dan's reason for a refusal.
  approved_domain: "Connected an own domain",
  refused_domain: "Refused an own domain",
  cleared_domain: "Took a removed domain out of Vercel",
  // A menu draft Dan saved in a shop (DAN-144), from the admin app or an AI key: the detail says how many items.
  menu_draft: "Saved a menu draft",
  // Names an AI key translated (DAN-137): the detail says how many, and into which language.
  menu_names_draft: "Saved a draft of translated names",
  // Test shops and removing a shop for good (DAN-160): the detail names the shop and its address.
  made_test_shop: "Made a test shop",
  removed_shop: "Removed a shop for good",
  // For an owner who asked and could not sign in (DAN-318): the detail says for which days.
  made_orders_file: "Made a file of the shop's orders",
  // Somebody Dan took off the waiting list (DAN-227): never who, because their address has just been deleted (DAN-250).
  removed_from_waitlist: "Took somebody off the waiting list",
  // Dan's own keys at AI providers (DAN-281): the detail says which, by its name, its provider and its last 4 characters.
  added_provider_key: "Added a key for Ask AI",
  edited_provider_key: "Changed a key for Ask AI",
  replaced_provider_key: "Replaced a key for Ask AI",
  default_provider_key: "Made a key the default for Ask AI",
  removed_provider_key: "Deleted a key for Ask AI",
};

/** What was done, in words. An action the app does not know yet still reads as words. */
export function actionWords(action: string): string {
  return ACTION_WORDS[action] ?? action.replace(/_/g, " ").replace(/^./, (first) => first.toUpperCase());
}

/** The languages a menu can be translated into, by the cloud's codes (DAN-137). */
const LANGUAGES: Record<string, string> = {
  zh_hans: "Simplified Chinese",
  ja: "Japanese",
  ko: "Korean",
  es: "Spanish",
  fr: "French",
  de: "German",
  it: "Italian",
  pt: "Portuguese",
  pl: "Polish",
  ro: "Romanian",
};

const onPlan = (word: string) => planWords(word === "pro" ? "PRO" : "BASIC");

/**
 * What the cloud noted on a line of the log, in words. Most notes are a name, an address or an email and stay as they
 * are. A plan, a deal and a saved draft are written there in the cloud's own shorthand. A note that has another form
 * than the one known here stays as it was written.
 */
export function detailWords({ action, detail }: Pick<Activity, "action" | "detail">): string {
  const reads = (form: RegExp) => form.exec(detail)?.slice(1);
  switch (action) {
    case "set_plan":
      return /^(basic|pro)$/.test(detail) ? onPlan(detail) : detail;
    case "set_deal": {
      const deal = reads(/^(\d+)bp \+ (\d+)p, cap (\d+)p, (\d+) free, offer (\d+) a month for (\d+) months$/);
      if (!deal) return detail;
      const [percentBp, fixedPence, capPence, freeCardOrders, offerOrdersPerMonth, offerMonths] = deal.map(Number);
      return dealText({ percentBp, fixedPence, capPence, freeCardOrders, offerOrdersPerMonth, offerMonths });
    }
    case "made_test_shop":
      return detail.replace(/, (basic|pro)$/, (_, plan) => `, ${onPlan(plan)}`);
    case "demo_subdomain":
      return detail.replace(/^https?:\/\//, "");
    case "menu_draft": {
      const draft = reads(/^Saved a menu draft with (\d+) items \((.+)\)\. Nothing was published\.$/);
      return draft ? `${counted(Number(draft[0]), "item")}, ${draft[1]}` : detail;
    }
    case "menu_names_draft": {
      const names = reads(/^Saved (\d+) (\w+) names as drafts \((.+)\)\. Nothing was published\.$/);
      return names ? `${counted(Number(names[0]), "name")} in ${LANGUAGES[names[1]] ?? names[1]}, ${names[2]}` : detail;
    }
    case "made_orders_file": {
      const days = reads(/^(\d{4}-\d\d-\d\d) to (\d{4}-\d\d-\d\d)$/)?.map((day) => DAY_AND_YEAR.format(Date.parse(`${day}T12:00:00Z`)));
      return days ? [...new Set(days)].join(" to ") : detail;
    }
    case "signed_out_everywhere":
      return detail.replace(/^1 sign-ins /, "1 sign-in ");
    default:
      return detail;
  }
}

export type EmailDeliveryWords = {
  text: string;
  tone: "plain" | "bad" | "quiet";
  /** sent, failed, not_configured, or unknown when the cloud did not say. */
  code: "sent" | "failed" | "not_configured" | "unknown";
};

/** What to tell Dan about the cloud's email of an invite or a reset link (DAN-59). */
export function emailDeliveryWords(delivery: { status?: string | null; message?: string | null } | null | undefined): EmailDeliveryWords {
  const status = delivery?.status?.trim().toLowerCase().replace(/\s+/g, "_") ?? "";
  const detail = delivery?.message?.trim() ?? "";
  if (status === "sent") return { code: "sent", tone: "plain", text: detail ? `The cloud has emailed it. ${detail}` : "The cloud has emailed it." };
  if (status === "failed") return { code: "failed", tone: "bad", text: detail ? `The cloud could not email it. ${detail}` : "The cloud could not email it." };
  if (status === "not_configured") {
    return {
      code: "not_configured",
      tone: "quiet",
      text: detail ? `Email sending is not set up on this cloud, so send the link yourself. ${detail}` : "Email sending is not set up on this cloud, so send the link yourself.",
    };
  }
  return { code: "unknown", tone: "quiet", text: "This cloud did not say whether it emailed the link." };
}

/** The plan's name as Dan says it (DAN-109). */
export function planWords(plan: Shop["plan"] | undefined): string {
  return plan === "PRO" ? "Dan Pro" : "Dan Basic";
}

/**
 * The new demo shop form, ready to send: each field trimmed, the address name
 * in lower case. Null until it has an address name, a name and a demo to
 * copy. The cloud checks the rest and says what it refuses.
 */
export function newDemoInput(form: { addressName: string; name: string; nameZh: string; from: string }): { addressName: string; name: string; nameZh: string; from: string } | null {
  const input = { addressName: form.addressName.trim().toLowerCase(), name: form.name.trim(), nameZh: form.nameZh.trim(), from: form.from.trim() };
  return input.addressName && input.name && input.from ? input : null;
}

/** A new test shop ready to send (DAN-160), or null until it has an address name, a name, a demo, a plan and the owner's email. */
export function newTestShopInput(form: NewTestShop): NewTestShop | null {
  const base = newDemoInput(form);
  const ownerEmail = form.ownerEmail.trim().toLowerCase();
  return base && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(ownerEmail) ? { ...base, plan: form.plan, ownerEmail } : null;
}

/** Dan typed the shop's address name (its id when it has none), so it may be removed for good (DAN-160). The cloud checks it too. */
export function removeConfirmed(shop: Pick<Shop, "id" | "addressName">, typed: string): boolean {
  const typedName = typed.trim().toLowerCase();
  return typedName !== "" && typedName === (shop.addressName ?? shop.id).toLowerCase();
}

/** The cloud's codes for why a shop's records are still needed (DAN-318). */
const NEEDED: Record<string, string> = {
  orders_kept: "an order of the last 7 years that was paid or accepted",
  refund_open: "a refund that is not settled",
  payment_open: "a payment that is not settled",
  order_open: "an order that is not finished",
};

/** "It has an order that is not finished.", or null when no reason is known here. */
export function neededWords(reasons: string[]): string | null {
  const known = reasons.flatMap((reason) => NEEDED[reason] ?? []);
  return known.length > 0 ? `It has ${listed(known)}.` : null;
}

/** A shop counted in the platform's own figures: not a demo, and not a test shop (DAN-160). */
export function countsAsReal(shop: Pick<Shop, "status" | "test">): boolean {
  return shop.status !== "demo" && !shop.test;
}

/** The status of an own domain in a word or two. */
export function domainStatusWords(status: string): Mark {
  switch (status) {
    case "ready":
      return { text: "Ready to connect", tone: "ok" };
    case "removed":
      return { text: "Removed by its owner", tone: "warn" };
    case "waiting":
      return { text: "Waiting for its record", tone: "none" };
    case "refused":
      return { text: "Refused", tone: "bad" };
    default:
      return { text: status, tone: "none" };
  }
}

/** What the cloud's last DNS check found, in words for Dan. Empty when the record points at Dan. */
export function domainFoundWords(request: Pick<DomainRequest, "found" | "foundValue" | "checkedAt">): string {
  if (!request.checkedAt) return "Not checked yet.";
  switch (request.found) {
    case null:
    case undefined:
    case "":
      return "";
    case "not_registered":
      return "The domain is not registered.";
    case "no_record":
      return "No record yet.";
    case "elsewhere":
      return request.foundValue ? `Points at ${request.foundValue}, not Dan.` : "Points somewhere else, not Dan.";
    case "unreachable":
      return "DNS could not be asked last time; the cloud tries again in five minutes.";
    default:
      return request.found;
  }
}

/** Who runs the domain's DNS: the company, else its first nameserver, else unknown. */
export function dnsCompany(request: Pick<DomainRequest, "provider" | "nameserver">): string {
  return request.provider ?? request.nameserver ?? "Not known yet";
}

/** A reason for refusing an own domain, ready to send: trimmed, 1 to 300 characters, else null. The owner reads it. */
export function refuseReason(text: string): string | null {
  const reason = text.trim();
  return reason.length >= 1 && reason.length <= 300 ? reason : null;
}
