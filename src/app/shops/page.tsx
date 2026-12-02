"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { getShops, type Shop } from "@/lib/api";
import { ago, machineVersionWords, money, PURCHASE_WORDS, purchaseTone, shopServerWords, statusTone, statusWords } from "@/lib/format";
import { onlineShare, periodOf, PERIODS, totalOf, type PeriodKey } from "@/lib/usage";
import { PageTitle, Pill, Problem } from "@/components/ui";
import { PeriodPicker } from "@/components/usage";
import { useLoad } from "@/components/use-load";

type SortKey = "orders" | "sales" | "online";

/** A shop's orders, sales and online share of sales for the period picked. */
function UsageCells({ shop, period }: { shop: Shop; period: PeriodKey }) {
  const used = periodOf(shop.usage, period);
  const online = onlineShare(used);
  return (
    <>
      <td className="p-2 text-right font-display tabular-nums" data-testid="shop-orders">
        {used.orders}
      </td>
      <td className="p-2 text-right tabular-nums" data-testid="shop-sales">
        {used.orders > 0 ? money(used.salesPence) : "-"}
      </td>
      <td className="p-2 text-right tabular-nums" data-testid="shop-online">
        {online === null ? "-" : `${online}%`}
      </td>
    </>
  );
}

export default function ShopsPage() {
  const { data, problem } = useLoad(getShops);
  const [search, setSearch] = useState("");
  // The period the usage columns are for, and the column the list is ordered by (newest shop first until one is picked).
  const [period, setPeriod] = useState<PeriodKey>("month");
  const [sort, setSort] = useState<SortKey | null>(null);
  const shown = useMemo(() => {
    const words = search.trim().toLowerCase();
    const found = (data ?? []).filter((shop) => !words || [shop.name, shop.addressName ?? "", shop.ownerEmail ?? "", shop.id].some((v) => v.toLowerCase().includes(words)));
    if (!sort) return found;
    const figure = (shop: Shop) => {
      const used = periodOf(shop.usage, period);
      // A shop that sold nothing has no online share: it goes last, under the ones at 0%.
      return sort === "orders" ? used.orders : sort === "sales" ? used.salesPence : (onlineShare(used) ?? -1);
    };
    return [...found].sort((a, b) => figure(b) - figure(a));
  }, [data, search, sort, period]);
  // The platform's own figures: every real shop, whatever the search shows.
  const platform = useMemo(() => totalOf((data ?? []).filter((shop) => shop.status !== "demo").map((shop) => shop.usage), period), [data, period]);
  const periodLabel = PERIODS.find((entry) => entry.key === period)?.label ?? "";
  const online = onlineShare(platform.period);
  return (
    <>
      <PageTitle title="Shops" lede="Every shop, newest first: where it lives, its machine, its card payments, its shop server, and how much it is used." />
      {data ? (
        <section className="mb-4 border border-rule bg-paper-raised p-4" data-testid="platform-usage">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-medium">All shops</h2>
            <PeriodPicker value={period} onChange={setPeriod} />
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
            {[
              ["Orders", String(platform.period.orders), "platform-orders"],
              ["Sales", money(platform.period.salesPence), "platform-sales"],
              ["Online, of sales", online === null ? "-" : `${online}%`, "platform-online"],
              ["Shops with an order", String(platform.active), "platform-active"],
            ].map(([label, value, testId]) => (
              <div key={label}>
                <dt className="text-xs tracking-wide text-ink-soft uppercase">{label}</dt>
                <dd className="font-display text-2xl font-medium tabular-nums" data-testid={testId}>
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-ink-soft">The demo shop is left out. Days are London days; cancelled orders are left out.</p>
        </section>
      ) : null}
      <label className="mb-4 block max-w-sm text-sm">
        Find a shop
        <input className="mt-1 block w-full border border-rule bg-paper-raised px-2 py-1.5" placeholder="Name, address name, owner email or id" value={search} onChange={(e) => setSearch(e.target.value)} data-testid="shop-search" />
      </label>
      <Problem>{problem}</Problem>
      {data ? (
        <div className="overflow-x-auto border border-rule">
          <table className="w-full min-w-[68rem] text-left text-sm">
            <thead className="bg-paper-deep text-xs tracking-wide text-ink-soft uppercase">
              <tr>
                <th className="p-2">Shop</th>
                <th className="p-2">Status</th>
                <th className="p-2">Shop server</th>
                <th className="p-2">Machine</th>
                <th className="p-2">Cards</th>
                <th className="p-2">Purchase</th>
                <th className="p-2">Owner</th>
                {(
                  [
                    ["orders", "Orders"],
                    ["sales", "Sales"],
                    ["online", "Online"],
                  ] as const
                ).map(([key, label]) => (
                  <th key={key} className="p-2 text-right" aria-sort={sort === key ? "descending" : undefined}>
                    <button
                      type="button"
                      className="cursor-pointer tracking-wide uppercase underline-offset-2 hover:underline"
                      onClick={() => setSort(sort === key ? null : key)}
                      title={sort === key ? "Back to newest shop first" : `Most ${label.toLowerCase()} first`}
                      data-testid={`sort-${key}`}
                    >
                      {label}
                      <span className="block text-[0.65rem] font-normal normal-case">
                        {periodLabel}
                        {sort === key ? " ↓" : ""}
                      </span>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {shown.map((shop) => (
                <tr key={shop.id} className="bg-paper-raised hover:bg-paper" data-testid="shop-row" data-shop={shop.addressName ?? shop.id}>
                  <td className="p-2">
                    <Link href={`/shops/${encodeURIComponent(shop.addressName ?? shop.id)}`} className="font-display font-medium underline-offset-2 hover:underline">
                      {shop.name}
                    </Link>
                    <span className="block font-mono text-xs text-ink-soft">{shop.addressName ?? shop.id}</span>
                  </td>
                  <td className="p-2">
                    <Pill tone={statusTone(shop)}>{statusWords(shop)}</Pill>
                    <span className="block text-xs text-ink-soft">{shop.home.replace("_", " ")}</span>
                  </td>
                  <td className="p-2">{shopServerWords(shop)}</td>
                  <td className="p-2 text-xs">
                    {shop.shopServer.state === "on" || shop.shopServer.state === "own_machine" ? (
                      <>
                        {ago(shop.shopServer.machineSeenAt)}
                        {shop.shopServer.updateAvailable || shop.shopServer.updateRequired ? (
                          <span className="block">
                            <Pill tone={machineVersionWords(shop.shopServer).tone} testId="machine-update">
                              {shop.shopServer.updateRequired ? "Update required" : "Update available"}
                            </Pill>
                          </span>
                        ) : null}
                      </>
                    ) : (
                      "-"
                    )}
                  </td>
                  <td className="p-2 text-xs">{shop.cards.stripeReady ? (shop.cards.termsAccepted ? "On" : "Waiting for terms") : shop.cards.stripeConnected ? "Stripe not finished" : "No Stripe"}</td>
                  <td className="p-2">
                    {shop.shopServer.purchase === "none" ? <span className="text-xs text-ink-soft">-</span> : <Pill tone={purchaseTone(shop.shopServer.purchase)}>{PURCHASE_WORDS[shop.shopServer.purchase]}</Pill>}
                  </td>
                  <td className="p-2 text-xs">{shop.ownerEmail ?? "-"}</td>
                  <UsageCells shop={shop} period={period} />
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length === 0 ? <p className="p-4 text-ink-soft">No shop matches.</p> : null}
        </div>
      ) : problem ? null : (
        <p className="text-ink-soft">Loading…</p>
      )}
    </>
  );
}
