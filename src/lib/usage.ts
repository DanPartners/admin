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

/** What the shop list can be ordered by. The cloud gives it newest shop first. */
export type ShopOrder = "newest" | "orders" | "sales" | "online";
export const SHOP_ORDERS: { key: ShopOrder; label: string }[] = [
  { key: "newest", label: "Newest first" },
  { key: "orders", label: "Most orders" },
  { key: "sales", label: "Most sales" },
  { key: "online", label: "Most online" },
];

/** The shops in the order picked, by their figures for the period. Shops that are level stay newest first. */
export function sortShops<T extends { usage: Usage }>(shops: T[], order: ShopOrder, key: PeriodKey): T[] {
  if (order === "newest") return shops;
  const figure = (shop: T) => {
    const used = periodOf(shop.usage, key);
    // A shop that sold nothing has no online share: it goes last, under the ones at 0%.
    return order === "orders" ? used.orders : order === "sales" ? used.salesPence : (onlineShare(used) ?? -1);
  };
  return [...shops].sort((a, b) => figure(b) - figure(a));
}
