"use client";

import { useState } from "react";
import type { Shop } from "@/lib/api";
import { ago, money, when } from "@/lib/format";
import { onlineShare, PART_WORDS, periodOf, PERIODS, share, shareText, type PeriodKey, type Split, type UsagePeriod } from "@/lib/usage";

/** Today, 7 days or 30 days: which period the figures are for. */
export function PeriodPicker({ value, onChange }: { value: PeriodKey; onChange: (key: PeriodKey) => void }) {
  return (
    <div className="inline-flex border border-rule" role="group" aria-label="Period">
      {PERIODS.map((period) => (
        <button
          key={period.key}
          type="button"
          aria-pressed={value === period.key}
          onClick={() => onChange(period.key)}
          className={`min-h-9 cursor-pointer px-3 text-sm font-medium ${value === period.key ? "bg-ink text-paper" : "bg-paper-raised text-ink-soft hover:bg-paper-deep"}`}
          data-testid={`period-${period.key}`}
        >
          {period.label}
        </button>
      ))}
    </div>
  );
}

/** One way of splitting the period's sales: each part's orders, amount and share of the amount. */
function SplitTable({ title, splits, period, testId }: { title: string; splits: Split[]; period: UsagePeriod; testId: string }) {
  return (
    <table className="w-full text-left text-sm" data-testid={testId}>
      <caption className="mb-1 text-left text-xs tracking-wide text-ink-soft uppercase">{title}</caption>
      <thead className="sr-only">
        <tr>
          <th>{title}</th>
          <th>Orders</th>
          <th>Sales</th>
          <th>Share of sales</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-rule border-y border-rule">
        {splits.map((split) => {
          const percent = share(split.salesPence, period.salesPence);
          return (
            <tr key={split.key} data-part={split.key}>
              <th scope="row" className="py-1.5 pr-2 font-normal">
                {PART_WORDS[split.key] ?? split.key}
              </th>
              <td className="py-1.5 pr-2 text-right tabular-nums">{split.orders}</td>
              <td className="py-1.5 pr-2 text-right tabular-nums">{money(split.salesPence)}</td>
              <td className="w-28 py-1.5">
                <span className="flex items-center gap-2">
                  {/* The bar is the share once more, for the eye; the figure beside it is what is read. */}
                  <span className="h-1.5 flex-1 bg-paper-deep" aria-hidden="true">
                    <span className="block h-full bg-ink" style={{ width: `${percent ?? 0}%` }} />
                  </span>
                  <span className="w-9 text-right text-xs tabular-nums">{shareText(split.salesPence, period.salesPence)}</span>
                </span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Figure({ label, children, testId }: { label: string; children: React.ReactNode; testId?: string }) {
  return (
    <div>
      <dt className="text-xs tracking-wide text-ink-soft uppercase">{label}</dt>
      <dd className="font-display text-2xl font-medium tabular-nums" data-testid={testId}>
        {children}
      </dd>
    </div>
  );
}

/** A shop's usage and how its sales split (DAN-60). Read only. */
export function UsageSection({ shop }: { shop: Shop }) {
  const [key, setKey] = useState<PeriodKey>("month");
  const period = periodOf(shop.usage, key);
  const online = onlineShare(period);
  const onlineOrders = period.bySource.find((split) => split.key === "online")?.orders ?? 0;
  return (
    <section className="border border-rule bg-paper-raised p-4 lg:col-span-2" data-testid="usage">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg font-medium">Usage and sales</h2>
        <PeriodPicker value={key} onChange={setKey} />
      </div>
      <dl className="mb-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
        <Figure label="Orders" testId="usage-orders">
          {period.orders}
        </Figure>
        <Figure label="Sales" testId="usage-sales">
          {money(period.salesPence)}
        </Figure>
        <Figure label="Online, of sales" testId="usage-online">
          {online === null ? "-" : `${online}%`}
          {period.orders > 0 ? (
            <span className="block font-body text-xs font-normal text-ink-soft">
              {onlineOrders} of {period.orders} orders
            </span>
          ) : null}
        </Figure>
        <Figure label="Average order">{period.orders > 0 ? money(Math.round(period.salesPence / period.orders)) : "-"}</Figure>
      </dl>
      {period.orders === 0 ? (
        <p className="text-sm text-ink-soft" data-testid="usage-none">
          No orders in this period.
        </p>
      ) : (
        <div className="grid gap-x-8 gap-y-4 md:grid-cols-3">
          <SplitTable title="Where the order came from" splits={period.bySource} period={period} testId="usage-source" />
          <SplitTable title="How it is received" splits={period.byFulfilment} period={period} testId="usage-fulfilment" />
          <SplitTable title="How it is paid" splits={period.byPayment} period={period} testId="usage-payment" />
        </div>
      )}
      <p className="mt-4 text-xs text-ink-soft">
        {shop.usage.ordersEver} order{shop.usage.ordersEver === 1 ? "" : "s"} ever · last order {shop.usage.lastOrderAt ? `${ago(shop.usage.lastOrderAt)} (${when(shop.usage.lastOrderAt)})` : "never"} · last sign-in still live{" "}
        {shop.usage.lastSignInAt ? ago(shop.usage.lastSignInAt) : "none"}. Days are London days; cancelled orders are left out; counter and phone orders count as paid in person.
      </p>
    </section>
  );
}
