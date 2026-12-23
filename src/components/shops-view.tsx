"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { getShops, type Shop } from "@/lib/api";
import { cardsWords, countsAsReal, money, planWords, statusTone, statusWords } from "@/lib/format";
import { onlineShare, periodOf, SHOP_ORDERS, sortShops, totalOf, type PeriodKey, type ShopOrder } from "@/lib/usage";
import { NewTestShop } from "./new-test-shop";
import { Cell, ColumnNames, Empty, Figure, Loading, PageTitle, Pill, Problem, Section, SelectField, TextField } from "./ui";
import { PeriodPicker } from "./usage";
import { useLoad } from "./use-load";

/** One row, and the names over the columns: a grid of the same columns from laptop width. */
const COLUMNS = "lg:grid-cols-[minmax(0,1.2fr)_8.5rem_5rem_7rem_minmax(0,1.5fr)_3.5rem_5.5rem_3.75rem] lg:gap-x-3";

export function ShopsView() {
  const { data, problem, reload } = useLoad(getShops);
  const [search, setSearch] = useState("");
  // The period the figures are for, and what the list is ordered by (newest shop first until another is picked).
  const [period, setPeriod] = useState<PeriodKey>("month");
  const [order, setOrder] = useState<ShopOrder>("newest");
  const shown = useMemo(() => {
    const words = search.trim().toLowerCase();
    const found = (data ?? []).filter((shop) => !words || [shop.name, shop.addressName ?? "", shop.ownerEmail ?? "", shop.id].some((v) => v.toLowerCase().includes(words)));
    return sortShops(found, order, period);
  }, [data, search, order, period]);
  // The platform's own figures: every real shop, whatever the search shows. The cloud leaves demo shops out of the list (DAN-105); test shops are listed but not counted (DAN-160).
  const platform = useMemo(() => totalOf((data ?? []).filter(countsAsReal).map((shop) => shop.usage), period), [data, period]);
  const online = onlineShare(platform.period);
  return (
    <>
      <PageTitle title="Shops" lede="Every shop, how it takes cards and how much it is used. Demo shops have a page of their own." action={data ? <NewTestShop onMade={reload} /> : null} />
      <Problem>{problem}</Problem>
      {data ? (
        <>
          <Section title="All shops" action={<PeriodPicker value={period} onChange={setPeriod} />} testId="platform-usage" className="mb-section">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
              <Figure label="Orders" testId="platform-orders">
                {platform.period.orders}
              </Figure>
              <Figure label="Sales" testId="platform-sales">
                {money(platform.period.salesPence)}
              </Figure>
              <Figure label="Online, of sales" testId="platform-online">
                {online === null ? "-" : `${online}%`}
              </Figure>
              <Figure label="Shops with an order" testId="platform-active">
                {platform.active}
              </Figure>
            </dl>
            <p className="mt-4 type-hint text-ink-soft">Demo and test shops are left out. Days are London days; cancelled orders are left out.</p>
          </Section>

          {data.length === 0 ? (
            <Empty testId="no-shops">No shops yet. A shop is here once someone you invited has made it.</Empty>
          ) : (
            <>
              <div className="mb-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_14rem]">
                <TextField label="Find a shop" type="search" placeholder="Name, address name, owner email or id" value={search} onChange={(e) => setSearch(e.target.value)} data-testid="shop-search" />
                <SelectField label="Order by" value={order} onChange={(e) => setOrder(e.target.value as ShopOrder)} data-testid="shop-order">
                  {SHOP_ORDERS.map(({ key, label }) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </SelectField>
              </div>
              <p className="sr-only" role="status">
                {shown.length} of {data.length} shops
              </p>
              {shown.length === 0 ? (
                <Empty testId="no-shop-matches">No shop matches “{search.trim()}”.</Empty>
              ) : (
                <>
                  <ColumnNames
                    className={COLUMNS}
                    names={[{ name: "Shop" }, { name: "Status" }, { name: "Plan" }, { name: "Cards" }, { name: "Owner" }, { name: "Orders", end: true }, { name: "Sales", end: true }, { name: "Online", end: true }]}
                  />
                  <ul className="list-card" data-testid="shop-list">
                    {shown.map((shop) => (
                      <ShopRow key={shop.id} shop={shop} period={period} />
                    ))}
                  </ul>
                </>
              )}
            </>
          )}
        </>
      ) : problem ? null : (
        <Loading />
      )}
    </>
  );
}

function ShopRow({ shop, period }: { shop: Shop; period: PeriodKey }) {
  const address = shop.addressName ?? shop.id;
  const used = periodOf(shop.usage, period);
  const online = onlineShare(used);
  return (
    <li className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-3 ${COLUMNS}`} data-testid="shop-row" data-shop={address}>
      <Link href={`/shops/${encodeURIComponent(address)}`} className="group flex min-h-control min-w-0 flex-col justify-center">
        <span className="font-semibold wrap-anywhere group-hover:underline group-hover:underline-offset-4">{shop.name}</span>
        <span className="font-mono text-sm wrap-anywhere text-ink-soft">{address}</span>
      </Link>
      <div className="flex flex-wrap justify-end gap-1.5 lg:justify-start">
        <Pill tone={statusTone(shop)}>{statusWords(shop)}</Pill>
        {shop.test ? (
          <Pill tone="warn" testId="shop-row-test">
            Test
          </Pill>
        ) : null}
      </div>
      <dl className="col-span-full flex flex-wrap gap-x-5 gap-y-1 lg:contents">
        <Cell label="Plan" testId="shop-row-plan">
          {planWords(shop.plan)}
        </Cell>
        <Cell label="Cards">{cardsWords(shop.cards)}</Cell>
        <Cell label="Owner">{shop.ownerEmail ?? "-"}</Cell>
        <Cell label="Orders" testId="shop-orders" end>
          {used.orders}
        </Cell>
        <Cell label="Sales" testId="shop-sales" end>
          {used.orders > 0 ? money(used.salesPence) : "-"}
        </Cell>
        <Cell label="Online" testId="shop-online" end>
          {online === null ? "-" : `${online}%`}
        </Cell>
      </dl>
    </li>
  );
}
