import type { Order } from "./api";
import { actionWords, money, type Mark } from "./format";

/**
 * How much a shop is used (DAN-60): what the cloud counts, and the words and
 * sums the admin app makes of it. The cloud gives, for today, the last 7 days
 * and the last 30 (London days), orders and sales split by where the order
 * came from, how it is received and how it is paid. Cancelled orders are left
 * out. An order with no payment record (counter, phone) is paid in person.
 */
export type Split = { key: string; orders: number; salesPence: number };
export type PeriodKey = "today" | "week" | "month";
export type UsagePeriod = { key: PeriodKey; orders: number; salesPence: number; bySource: Split[]; byFulfilment: Split[]; byPayment: Split[] };
export type Usage = { periods: UsagePeriod[]; ordersEver: number; lastOrderAt: string | null; lastSignInAt: string | null };

const SPLIT = "key orders salesPence";
export const USAGE = `usage { ordersEver lastOrderAt lastSignInAt periods { key orders salesPence bySource { ${SPLIT} } byFulfilment { ${SPLIT} } byPayment { ${SPLIT} } } }`;

export const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "week", label: "7 days" },
  { key: "month", label: "30 days" },
];

export const PART_WORDS: Record<string, string> = {
  online: "Online",
  counter: "Counter",
  phone: "Phone",
  collection: "Collection",
  delivery: "Delivery",
  eat_in: "Eat in",
  card: "Card online",
  in_person: "In person",
  bank_transfer: "Bank transfer",
};

const EMPTY: Omit<UsagePeriod, "key"> = { orders: 0, salesPence: 0, bySource: [], byFulfilment: [], byPayment: [] };

/** One period of a shop's usage; nothing counted where the cloud gave none. */
export function periodOf(usage: Usage | null | undefined, key: PeriodKey): UsagePeriod {
  return usage?.periods.find((period) => period.key === key) ?? { key, ...EMPTY };
}

/** A part of a whole as a whole percent, or null when there is no whole. */
export function share(part: number, whole: number): number | null {
  return whole > 0 ? Math.round((part / whole) * 100) : null;
}

/** "62%", or "-" when nothing was sold. */
export function shareText(part: number, whole: number): string {
  const percent = share(part, whole);
  return percent === null ? "-" : `${percent}%`;
}

/** The online part of a period's sales, by amount: null when nothing was sold. */
export function onlineShare(period: UsagePeriod): number | null {
  const online = period.bySource.find((split) => split.key === "online");
  return share(online?.salesPence ?? 0, period.salesPence);
}

function addSplits(into: Split[], more: Split[]): Split[] {
  const out = into.map((split) => ({ ...split }));
  for (const split of more) {
    const found = out.find((entry) => entry.key === split.key);
    if (found) {
      found.orders += split.orders;
      found.salesPence += split.salesPence;
    } else {
      out.push({ ...split });
    }
  }
  return out;
}

/** Many shops' usage for one period, added up, and how many of them took an order in it. */
export function totalOf(usages: (Usage | null | undefined)[], key: PeriodKey): { period: UsagePeriod; active: number } {
  let period: UsagePeriod = { key, ...EMPTY };
  let active = 0;
  for (const usage of usages) {
    const one = periodOf(usage, key);
    if (one.orders > 0) active += 1;
    period = {
      key,
      orders: period.orders + one.orders,
      salesPence: period.salesPence + one.salesPence,
      bySource: addSplits(period.bySource, one.bySource),
      byFulfilment: addSplits(period.byFulfilment, one.byFulfilment),
      byPayment: addSplits(period.byPayment, one.byPayment),
    };
  }
  return { period, active };
}

/** A number to read at a glance: "49,816", and from a million "1.24m". */
function shortNumber(count: number): string {
  if (count < 1_000_000) return count.toLocaleString("en-GB");
  return `${(count / 1_000_000).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}m`;
}

/** A sum to read at a glance: "£486.20", and from £1,000 without its pence, "£49,816". */
export function shortMoney(pence: number): string {
  return pence < 100_000 ? money(pence) : `£${shortNumber(Math.round(pence / 100))}`;
}

/** The figures Home gives of all the real shops together, ready to be read. */
export type Figures = { orders: string; sales: string; online: string; active: string };

export function figuresOf(usages: (Usage | null | undefined)[], key: PeriodKey): Figures {
  const { period, active } = totalOf(usages, key);
  const online = onlineShare(period);
  return {
    orders: shortNumber(period.orders),
    sales: shortMoney(period.salesPence),
    online: online === null ? "-" : `${online}%`,
    active: active.toLocaleString("en-GB"),
  };
}

/** The days whose figure stands small under a figure: today's own, and under today's the last 7 days. */
export function periodUnder(key: PeriodKey): PeriodKey {
  return key === "today" ? "week" : "today";
}

/** What an order came to on average, in pence. Null when there was none. */
export function averagePence(period: Pick<UsagePeriod, "orders" | "salesPence">): number | null {
  return period.orders > 0 ? Math.round(period.salesPence / period.orders) : null;
}

const PERIOD_KEY = "dan.admin.period";

/** The days Home counts. This browser remembers Dan's choice; to begin with it is 7 days. */
export function readPeriod(): PeriodKey {
  try {
    return PERIODS.find(({ key }) => key === window.localStorage.getItem(PERIOD_KEY))?.key ?? "week";
  } catch {
    // Storage can be switched off.
    return "week";
  }
}

export function savePeriod(key: PeriodKey) {
  try {
    window.localStorage.setItem(PERIOD_KEY, key);
  } catch {
    // It stays as it is until the app is loaded again.
  }
}

const ORDER_MARKS: Record<string, Mark> = {
  new: { text: "New", tone: "bad" },
  preparing: { text: "Preparing", tone: "warn" },
  ready: { text: "Ready", tone: "ok" },
  completed: { text: "Completed", tone: "ok" },
  cancelled: { text: "Cancelled", tone: "none" },
};

/** How an order stands, in the dashboard's words and colours. A word the app does not know yet still reads as one. */
export function orderMark(status: string): Mark {
  return ORDER_MARKS[status] ?? { text: actionWords(status), tone: "none" };
}

/** Where an order came from and how it is received: "Online, collection". */
export function orderWay(order: Pick<Order, "source" | "fulfilment">): string {
  const [source, fulfilment] = [order.source, order.fulfilment].map((word) => PART_WORDS[word] ?? actionWords(word));
  return `${source}, ${fulfilment.toLowerCase()}`;
}

const PAID_HOW: Record<string, string> = { card: "online", at_shop: "in person", bank_transfer: "by bank transfer" };

/**
 * How an order is paid, from the cloud's "card paid" or "at_shop due". A dash is
 * an order with no payment record, from the counter or the phone: paid in person.
 */
export function paidWords(payment: string): string {
  if (payment === "-") return "Paid in person";
  const [method, status] = payment.split(" ");
  const how = PAID_HOW[method];
  if (how && status === "paid") return `Paid ${how}`;
  if (how && status === "due") return `To pay ${how}`;
  return actionWords(payment);
}
