import type { Deal, Shop } from "./api";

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

export function money(pence: number): string {
  // Thousands are grouped: a month's sales reads as £2,661.61.
  return pence < 100 && pence > 0 ? `${pence}p` : `£${(pence / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** "0.5% + 10p, at most £1.00; 100 free card orders a month for 6 months". */
export function dealText(deal: Deal | null | undefined): string {
  if (!deal) return "-";
  const percent = (deal.percentBp / 100).toFixed(2).replace(/\.?0+$/, "");
  const parts = [`${percent}%${deal.fixedPence > 0 ? ` + ${money(deal.fixedPence)}` : ""}, at most ${money(deal.capPence)}`];
  if (deal.freeCardOrders > 0) parts.push(`first ${deal.freeCardOrders} card orders free`);
  if (deal.offerOrdersPerMonth > 0) parts.push(`${deal.offerOrdersPerMonth} free card orders a month for ${deal.offerMonths} months`);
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

/** What a shop's shop server is, in a few words. */
export function shopServerWords(shop: Shop): string {
  const server = shop.shopServer;
  switch (server.state) {
    case "own_machine":
      return "Own machine (before DAN-34)";
    case "on":
      return server.withoutPayment ? "On (without payment)" : "On";
    case "withdrawn":
      return "Withdrawn";
    default:
      return "None";
  }
}

/**
 * A shop machine's version, and whether it is behind (DAN-49): "v0.1.0",
 * "v0.1.0, update available (v0.2.0)" or "v0.1.0, update required (v0.2.0)".
 * `tone` is for the pill: bad when it no longer syncs, warn when behind.
 */
export function machineVersionWords(server: Shop["shopServer"]): { text: string; tone: "ok" | "warn" | "bad" | "quiet" } {
  if (!server.machineVersion) return { text: "Not said yet", tone: "quiet" };
  const current = `v${server.machineVersion}`;
  if (server.updateRequired) return { text: `${current}, update required (v${server.latestVersion})`, tone: "bad" };
  if (server.updateAvailable) return { text: `${current}, update available (v${server.latestVersion})`, tone: "warn" };
  return { text: `${current}, latest`, tone: "ok" };
}

export const PURCHASE_WORDS: Record<Shop["shopServer"]["purchase"], string> = {
  none: "Not bought",
  checkout: "At checkout, not paid",
  paid: "Paid",
  payment_failed: "Payment failed",
  cancelling: "Cancelled, ending",
  ended: "Ended",
};

export const ACTION_WORDS: Record<string, string> = {
  signed_in: "Signed in",
  invited: "Invited",
  reset_link: "Made a reset link",
  activated_shop_server: "Switched the shop server on",
  deactivated_shop_server: "Withdrew the shop server",
  rotated_key: "Issued a new key",
  set_deal: "Set a deal",
  reset_stripe: "Reset the Stripe connection",
  opened_support: "Made a support session link",
  reset_uber: "Reset Uber Direct",
  // Dan's own suspension (DAN-88): not the owner's open and closed. The action names stay, so older entries read the same.
  closed_shop: "Suspended the shop",
  reopened_shop: "Restored the shop",
  published_terms: "Published terms",
  withdrew_terms: "Withdrew terms",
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

export function statusTone(shop: Shop): string {
  return shop.status === "open" ? "good" : shop.status === "closed" ? "bad" : "quiet";
}

/**
 * Dan's status for a shop, in words that do not clash with the owner's own
 * open and closed (DAN-88): the API's `open` is "active", `closed` (Dan's
 * suspension) is "suspended".
 */
export function statusWords(shop: Shop): string {
  return shop.status === "open" ? "active" : shop.status === "closed" ? "suspended" : shop.status;
}

export function purchaseTone(purchase: Shop["shopServer"]["purchase"]): string {
  return purchase === "paid" ? "good" : purchase === "payment_failed" ? "bad" : purchase === "cancelling" ? "warn" : "quiet";
}
