import type { Deal, DomainRequest, NewTestShop, Shop } from "./api";

const LONDON = "Europe/London";

/** "27 Nov 2026, 14:02", in London time. */
export function when(iso: string | null | undefined): string {
  if (!iso) return "-";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: LONDON }).format(date);
}

/** "just now", "5 min ago", "3 h ago", "2 days ago". */
export function ago(iso: string | null | undefined, now: number = Date.now()): string {
  if (!iso) return "never";
  const seconds = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (Number.isNaN(seconds)) return "never";
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)} h ago`;
  const days = Math.floor(seconds / 86_400);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

/** An order's number as the shop and its customers see it: #0001, #0023, then #10000 past 9999 (DAN-149). */
export function orderLabel(number: number): string {
  return `#${String(number).padStart(4, "0")}`;
}

export function money(pence: number): string {
  // Thousands are grouped: a month's sales reads as £2,661.61.
  return pence < 100 && pence > 0 ? `${pence}p` : `£${(pence / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** "0.5% + 10p on each order paid online, at most £1.00; 100 free orders a month for 6 months" (DAN-247). */
export function dealText(deal: Deal | null | undefined): string {
  if (!deal) return "-";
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
  // Test shops and removing a shop for good (DAN-160): the detail names the shop and its address.
  made_test_shop: "Made a test shop",
  removed_shop: "Removed a shop for good",
};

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

/** A tag's colour (Pill in src/components/ui.tsx): green is on, amber to keep an eye on, red to act on, grey the rest. */
type Tone = "ok" | "warn" | "accent" | "quiet";

export function statusTone(shop: Pick<Shop, "status">): Tone {
  return shop.status === "open" ? "ok" : shop.status === "closed" ? "accent" : "quiet";
}

/**
 * Dan's status for a shop, in words that do not clash with the owner's own
 * open and closed (DAN-88): the API's `open` is "Active", `closed` (Dan's
 * suspension) is "Suspended".
 */
export function statusWords(shop: Pick<Shop, "status">): string {
  return shop.status === "open" ? "Active" : shop.status === "closed" ? "Suspended" : shop.status === "demo" ? "Demo" : shop.status;
}

/** Whether a shop takes cards, in a word or two: through Stripe, or on its own Square account (DAN-98). */
export function cardsWords(cards: Shop["cards"]): string {
  if (cards.till === "square") return cards.squareReady ? "On, Square" : cards.squareConnected ? "Square not finished" : "Square not connected";
  return cards.stripeReady ? (cards.termsAccepted ? "On" : "Waiting for terms") : cards.stripeConnected ? "Stripe not finished" : "No Stripe";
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

/** A shop counted in the platform's own figures: not a demo, and not a test shop (DAN-160). */
export function countsAsReal(shop: Pick<Shop, "status" | "test">): boolean {
  return shop.status !== "demo" && !shop.test;
}

/** The order Dan works through own domains: ready to connect, removed (take out of Vercel), waiting for DNS, refused. */
const DOMAIN_ORDER: Record<string, number> = { ready: 0, removed: 1, waiting: 2, refused: 3 };

/** Own domains in the order Dan works through them, oldest first within each (DAN-123). The cloud sorts them so too. */
export function sortDomainRequests(requests: DomainRequest[]): DomainRequest[] {
  return [...requests].sort((a, b) => (DOMAIN_ORDER[a.status] ?? 9) - (DOMAIN_ORDER[b.status] ?? 9) || a.requestedAt.localeCompare(b.requestedAt));
}

/** The status of an own domain in a word, with its tag's colour. */
export function domainStatusWords(status: string): { text: string; tone: Tone } {
  switch (status) {
    case "ready":
      return { text: "Ready to connect", tone: "ok" };
    case "removed":
      return { text: "Removed", tone: "warn" };
    case "waiting":
      return { text: "Waiting for DNS", tone: "quiet" };
    case "refused":
      return { text: "Refused", tone: "accent" };
    default:
      return { text: status, tone: "quiet" };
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
