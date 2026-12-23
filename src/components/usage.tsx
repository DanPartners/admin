"use client";

import { useState } from "react";
import type { Shop } from "@/lib/api";
import { ago, money, when } from "@/lib/format";
import { onlineShare, PART_WORDS, periodOf, PERIODS, share, shareText, type PeriodKey, type Split, type UsagePeriod } from "@/lib/usage";
import { Figure, Section, Segment, Segmented } from "./ui";

/** Today, 7 days or 30 days: which period the figures are for. */
export function PeriodPicker({ value, onChange }: { value: PeriodKey; onChange: (key: PeriodKey) => void }) {
  return (
    <Segmented label="Period">
      {PERIODS.map((period) => (
        <Segment key={period.key} pressed={value === period.key} onClick={() => onChange(period.key)} data-testid={`period-${period.key}`}>
          {period.label}
        </Segment>
      ))}
    </Segmented>
  );
}

/** One way of splitting the period's sales: each part's orders, amount and share of the amount. */
function SplitTable({ title, splits, period, testId }: { title: string; splits: Split[]; period: UsagePeriod; testId: string }) {
  return (
    <table className="w-full text-left" data-testid={testId}>
      <caption className="mb-1 text-left type-label text-ink-soft">{title}</caption>
      <thead className="sr-only">
        <tr>
          <th>{title}</th>
          <th>Orders</th>
          <th>Sales</th>
          <th>Share of sales</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-rule-faint">
        {splits.map((split) => {
          const percent = share(split.salesPence, period.salesPence);
          return (
            <tr key={split.key} data-part={split.key}>
              <th scope="row" className="py-2 pr-2 font-normal">
                {PART_WORDS[split.key] ?? split.key}
                {/* The bar is the share once more, for the eye; the figure at the end of the line is what is read. */}
                <span className="mt-1 block h-1.5 w-full rounded-full bg-tint-2" aria-hidden>
                  <span className="block h-full rounded-full bg-ink" style={{ width: `${percent ?? 0}%` }} />
                </span>
              </th>
              <td className="py-2 pr-3 text-right align-top tabular-nums">{split.orders}</td>
              <td className="py-2 pr-3 text-right align-top tabular-nums">{money(split.salesPence)}</td>
              <td className="w-10 py-2 text-right align-top text-ink-soft tabular-nums">{shareText(split.salesPence, period.salesPence)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** A shop's usage and how its sales split (DAN-60). Read only. */
export function UsageSection({ shop }: { shop: Shop }) {
  const [key, setKey] = useState<PeriodKey>("month");
  const period = periodOf(shop.usage, key);
  const online = onlineShare(period);
  const onlineOrders = period.bySource.find((split) => split.key === "online")?.orders ?? 0;
  return (
    <Section title="Usage and sales" action={<PeriodPicker value={key} onChange={setKey} />} testId="usage" className="lg:col-span-2">
      <dl className="mb-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
        <Figure label="Orders" testId="usage-orders">
          {period.orders}
        </Figure>
        <Figure label="Sales" testId="usage-sales">
          {money(period.salesPence)}
        </Figure>
        <Figure label="Online, of sales" testId="usage-online" note={period.orders > 0 ? `${onlineOrders} of ${period.orders} orders` : undefined}>
          {online === null ? "-" : `${online}%`}
        </Figure>
        <Figure label="Average order">{period.orders > 0 ? money(Math.round(period.salesPence / period.orders)) : "-"}</Figure>
      </dl>
      {period.orders === 0 ? (
        <p className="text-ink-soft" data-testid="usage-none">
          No orders in this period.
        </p>
      ) : (
        <div className="grid gap-x-10 gap-y-5 md:grid-cols-3">
          <SplitTable title="Where the order came from" splits={period.bySource} period={period} testId="usage-source" />
          <SplitTable title="How it is received" splits={period.byFulfilment} period={period} testId="usage-fulfilment" />
          <SplitTable title="How it is paid" splits={period.byPayment} period={period} testId="usage-payment" />
        </div>
      )}
      <p className="mt-5 type-hint text-ink-soft">
        {shop.usage.ordersEver} order{shop.usage.ordersEver === 1 ? "" : "s"} ever · last order {shop.usage.lastOrderAt ? `${ago(shop.usage.lastOrderAt)} (${when(shop.usage.lastOrderAt)})` : "never"} · last sign-in still live{" "}
        {shop.usage.lastSignInAt ? ago(shop.usage.lastSignInAt) : "none"}. Days are London days; cancelled orders are left out; counter and phone orders count as paid in person.
      </p>
    </Section>
  );
}
