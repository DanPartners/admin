"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import type { Known } from "@/lib/answers";
import type { Shop, Usages } from "@/lib/api";
import { ago, counted, money } from "@/lib/format";
import { cardsOf, shopMark, shopPath, type ShopKind } from "@/lib/shop";
import { namedOrders, parseShopsView, shopRows, shopsPath, unreadIn, withoutFilters, type ShopRow, type ShopSort, type ShopsView as View } from "@/lib/shops-list";
import { onlineShare, periodOf, totalOf, type Usage, type UsagePeriod } from "@/lib/usage";
import { DataTable, type DataColumn } from "./data-table";
import { Figure } from "./figure";
import { FilterToolbar, type Filter } from "./filter-toolbar";
import { LoadError } from "./load-error";
import { ReadAt } from "./read-at";
import { RowLink } from "./row-link";
import { StateWord } from "./state-word";
import { Button } from "./ui";
import type { ListPlace } from "./use-list-place";
import { useNow } from "./use-now";

/** What stands in a list that has no rows. */
export type Empty = Parameters<typeof DataTable>[0]["empty"];

/** An answer that can be asked for again. */
export type Asked<T> = Known<T> & { reload: () => void };

/** By the words that each has in the address (`shopsPath`). */
const FILTERS: (Pick<Filter, "name" | "options" | "always"> & { key: string })[] = [
  {
    key: "state",
    name: "State",
    options: [
      { value: "active", label: "Active" },
      { value: "suspended", label: "Suspended" },
    ],
  },
  {
    key: "plan",
    name: "Plan",
    options: [
      { value: "basic", label: "Dan Basic" },
      { value: "pro", label: "Dan Pro" },
    ],
  },
  {
    key: "cards",
    name: "Cards",
    options: [
      { value: "on", label: "Cards on" },
      { value: "unfinished", label: "Cards not finished" },
      { value: "none", label: "No cards" },
    ],
  },
  {
    key: "orders",
    name: "Orders",
    options: [
      { value: "none", label: "No order yet" },
      { value: "quiet", label: "No order for 7 days" },
    ],
  },
  {
    key: "period",
    name: "Period",
    options: [
      { value: "today", label: "Today" },
      { value: "week", label: "Last 7 days" },
      { value: "month", label: "Last 30 days" },
    ],
    always: true,
  },
];

const PERIOD_WORDS = { today: "today", week: "last 7 days", month: "last 30 days" };

/**
 * The real shops, or the test shops. The names come first. The figures need
 * every shop's own database, so they come later into their columns, and the
 * list stands without them.
 */
export function ShopsList({
  view,
  shops,
  usages,
  place: { typed, setTyped, openedId, open },
  onShow,
  onNewTest,
  empty,
}: {
  view: View;
  shops: Asked<Shop[]>;
  usages: Asked<Usages>;
  place: ListPlace;
  onShow: (next: View) => void;
  onNewTest: () => void;
  empty: Empty;
}) {
  const now = useNow();
  const isReading = usages.busy || (usages.data === undefined && !usages.problem);
  /** The filter for orders needs the figures. */
  const isUntold = view.orders !== null && !usages.data;
  const rows = shops.data && !(isUntold && isReading) ? shopRows(shops.data, usages.data ?? null, view, typed) : undefined;
  const unread = unreadIn(shops.data ?? [], usages.data ?? null, view, typed);
  const failed = [shops, usages].filter((one) => one.problem !== null);
  const toAll = () => onShow(withoutFilters(view));

  const chosen = new URLSearchParams(shopsPath(view).split("?")[1]);
  const filters = FILTERS.map(({ key, ...filter }): Filter => ({
    ...filter,
    value: key === "period" ? view.period : (chosen.get(key) ?? ""),
    onChoose(value) {
      chosen.set(key, value);
      onShow(parseShopsView(chosen));
    },
  }));

  const figure: ReadFigure = (usage, say) => (usage ? say(usage) : usage === undefined && isReading ? undefined : null);

  return (
    <>
      <FilterToolbar
        label="Which shops are shown"
        search={{ label: "Name, address, owner or domain", text: typed, onText: setTyped, testId: "shop-search" }}
        filters={filters}
        result={rows ? `Show ${counted(rows.length, "shop")}` : "Show the shops"}
        onClear={() => {
          setTyped("");
          toAll();
        }}
      />
      {failed.length > 0 ? (
        <LoadError busy={failed.some((one) => one.busy)} onRetry={() => failed.forEach((one) => one.reload())}>
          {shops.problem ? "The shops" : "The figures"} could not be read{(shops.problem ? shops : usages).data ? " again" : ""}. {failed[0].problem}
        </LoadError>
      ) : unread > 0 ? (
        <LoadError warn busy={usages.busy} onRetry={usages.reload}>
          The figures of {counted(unread, "shop")} could not be read
          {view.orders ? ", so this list can be too short" : rows && rows.length > unread ? ", and are not in the sums" : ""}.
        </LoadError>
      ) : null}
      {shops.data || !shops.problem ? (
        <DataTable<ShopRow, ShopSort>
          name="shops"
          label={view.show === "test" ? "Test shops" : "Real shops"}
          rows={rows}
          columns={columnsOf({ view, now, figure, onOpen: open })}
          rowKey={({ shop }) => shop.id}
          rowProps={({ shop }) => ({ "data-testid": "shop-row", "data-shop": shop.addressName ?? shop.id })}
          order={view}
          orders={namedOrders(view)}
          onOrder={(order) => onShow({ ...view, ...order })}
          count={`${counted(rows?.length ?? 0, "shop")} · ${PERIOD_WORDS[view.period]}`}
          isOld={shops.old}
          empty={isUntold ? { ...empty, words: "This filter needs the figures, and they could not be read.", action: <Button onClick={toAll}>Clear</Button> } : empty}
          openedKey={openedId}
          total={rows && rows.length > 1 ? totalsOf(rows, view, isReading) : undefined}
          footer={
            <>
              {rows?.length ? <Notes show={view.show} onNewTest={onNewTest} /> : null}
              <ReadAt
                at={usages.readAt === null ? shops.readAt : Math.min(usages.readAt, shops.readAt ?? usages.readAt)}
                busy={shops.busy || usages.busy}
                onAgain={() => {
                  shops.reload();
                  usages.reload();
                }}
                what="the shops"
              />
            </>
          }
          testId="shop-list"
        />
      ) : null}
    </>
  );
}

/** Undefined while it is being read, null when it could not be. */
type FigureValue = string | number | null | undefined;
type ReadFigure = (usage: Usage | null | undefined, say: (usage: Usage) => string | number) => FigureValue;

/**
 * The sums of what is shown, as its last row. A shop whose figures could not be
 * read is not in them, which the line over the list says.
 */
function totalsOf(rows: ShopRow[], { period }: View, isReading: boolean): Record<string, ReactNode> {
  const read = rows.map(({ usage }) => usage);
  const sum = totalOf(read, period).period;
  const figure = (value: string | number): FigureValue => (read.some(Boolean) ? value : isReading ? undefined : null);
  return {
    name: "Together",
    orders: <FigureCell value={figure(sum.orders)} after={ordersAfter(sum.orders)} testId="total-orders" />,
    sales: <FigureCell value={figure(money(sum.salesPence))} testId="total-sales" />,
    online: <FigureCell value={figure(onlineWords(sum))} after="online" testId="total-online" />,
  };
}

/** A figure in its column. In rows of two lines there is no heading, so it says itself what it counts. */
function FigureCell({ value, after, testId }: { value: FigureValue; after?: string; testId: string }) {
  return (
    <>
      <span data-testid={testId}>
        <Figure value={value} />
      </span>
      {after && value !== undefined && value !== null && value !== "-" ? <span className="in-rows"> {after}</span> : null}
    </>
  );
}

const ordersAfter = (orders: number) => (orders === 1 ? "order" : "orders");

function onlineWords(period: UsagePeriod): string {
  const share = onlineShare(period);
  return share === null ? "-" : `${share}%`;
}

/**
 * Where a figure stands in rows of two lines. The first is what the list is in
 * order of, else the sales. A narrow list has room for only that one. A table
 * leaves out the online share until there is room for it, or, when the list goes
 * by that, the orders.
 */
function figureClass(figure: "orders" | "sales" | "online", { sort }: View): string {
  const first = sort === "orders" || sort === "online" ? sort : "sales";
  const second = first === "sales" ? "orders" : "sales";
  const place = figure === first ? "is-first" : figure === second ? "is-next" : "in-table";
  const isExtra = figure === (sort === "online" ? "orders" : "online");
  return `is-number is-end ${place}${isExtra ? " is-extra" : ""}`;
}

const planOf = (shop: Shop) => (shop.plan === "PRO" ? "Pro" : "Basic");

function columnsOf({ view, now, figure, onOpen }: { view: View; now: number; figure: ReadFigure; onOpen: (id: string) => void }): DataColumn<ShopRow, ShopSort>[] {
  return [
    {
      key: "name",
      header: "Shop",
      sortKey: "name",
      firstDir: "asc",
      render: ({ shop, because }) => (
        <>
          <RowLink href={shopPath(shop)} className="row-name" onClick={() => onOpen(shop.id)}>
            {shop.name}
          </RowLink>
          {because && because !== shop.addressName ? (
            <span className="row-more is-whole">{because}</span>
          ) : shop.addressName ? (
            <span className={`row-more font-mono${because ? "" : " in-table"}`}>{shop.addressName}</span>
          ) : null}
        </>
      ),
    },
    {
      key: "state",
      header: "State",
      render: ({ shop, usage }) => {
        const mark = shopMark(shop, usage);
        return (
          <>
            <StateWord mark={mark} testId="shop-state" />
            <span className="in-rows">
              {" · "}
              {planOf(shop)}
              {usage && mark.text !== "No order yet" ? (
                <>
                  {" · "}
                  <span className="whitespace-nowrap">
                    <span className="sr-only">last order </span>
                    {usage.lastOrderAt ? ago(usage.lastOrderAt, now) : "no order yet"}
                  </span>
                </>
              ) : null}
            </span>
          </>
        );
      },
    },
    { key: "plan", header: "Plan", className: "in-table", render: ({ shop }) => <span data-testid="shop-row-plan">{planOf(shop)}</span> },
    { key: "cards", header: "Cards", className: "in-table is-extra", render: ({ shop }) => cardsOf(shop.cards).text },
    {
      key: "last",
      header: "Last order",
      sortKey: "last",
      className: "in-table",
      render: ({ usage }) => <Figure value={figure(usage, ({ lastOrderAt }) => (lastOrderAt ? ago(lastOrderAt, now) : "Never"))} />,
    },
    {
      key: "orders",
      header: "Orders",
      sortKey: "orders",
      className: figureClass("orders", view),
      render: ({ usage }) => {
        const { orders } = periodOf(usage, view.period);
        return <FigureCell value={figure(usage, () => orders)} after={ordersAfter(orders)} testId="shop-orders" />;
      },
    },
    {
      key: "sales",
      header: "Sales",
      sortKey: "sales",
      className: figureClass("sales", view),
      render: ({ usage }) => <FigureCell value={figure(usage, (known) => money(periodOf(known, view.period).salesPence))} testId="shop-sales" />,
    },
    {
      key: "online",
      header: "Online",
      sortKey: "online",
      className: figureClass("online", view),
      render: ({ usage }) => <FigureCell value={figure(usage, (known) => onlineWords(periodOf(known, view.period)))} after="online" testId="shop-online" />,
    },
  ];
}

/** Under the rows: what the figures count, and how one more shop gets there. */
function Notes({ show, onNewTest }: { show: ShopKind; onNewTest: () => void }) {
  return (
    <>
      <p className="card-note">
        Orders and sales are of London days, without cancelled orders. Last order and No order yet count cancelled ones too. Online is the share of the sales
        that was ordered online.{show === "test" ? " Test shops are not in Home's numbers." : ""}
      </p>
      {show === "real" ? (
        <p className="card-note list-joins">
          <span>A real shop joins with an invite.</span>
          <Link href="/people" className="inline-link">
            Go to People
          </Link>
          <button type="button" className="link-button" onClick={onNewTest}>
            New test shop
          </button>
        </p>
      ) : null}
    </>
  );
}
