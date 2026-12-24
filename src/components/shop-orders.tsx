"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { Order } from "@/lib/api";
import { clock, londonDay, money, orderLabel, shortDay } from "@/lib/format";
import { moreOrdersOf, ordersOf } from "@/lib/questions";
import { orderMark, orderWay, paidWords } from "@/lib/usage";
import { Bones, Card } from "./card";
import { LoadError } from "./load-error";
import { ReadAt } from "./read-at";
import { StateWord } from "./state-word";
import { useAnswer } from "./use-answer";
import { useNow } from "./use-now";

/** How many the page asks for to begin with, and the most the cloud gives. */
const FIRST = 20;
const MOST = 100;

/** A shop's latest orders, to find the one its owner is ringing about. Nothing in them says who the customer is. */
export function ShopOrders({ shopId, isDemo }: { shopId: string; isDemo: boolean }) {
  const now = useNow();
  const [wantsMore, setWantsMore] = useState(false);
  const more = useAnswer(wantsMore ? moreOrdersOf(shopId) : null);
  const first = useAnswer(more.data ? null : ordersOf(shopId));
  const shown = more.data ? more : first;
  const orders = shown.data;
  const list = useRef<HTMLUListElement>(null);

  // The button that asked for them goes then, so the first of the new lines gets its focus.
  const hasMore = more.data !== undefined;
  useLayoutEffect(() => {
    if (!hasMore || document.activeElement !== document.body) return;
    const line = list.current?.children[FIRST] ?? list.current?.lastElementChild;
    if (line instanceof HTMLElement) line.focus({ preventScroll: true });
  }, [hasMore]);

  return (
    <Card title="Recent orders" after={orders && orders.length >= FIRST ? <span className="meta">the last {orders.length}</span> : null} testId="recent-orders">
      {shown.problem ? (
        <LoadError busy={shown.busy} onRetry={shown.reload}>
          The orders could not be read{orders ? " again" : ""}. {shown.problem}
        </LoadError>
      ) : null}
      {orders === undefined ? (
        shown.problem ? null : (
          <Bones rows={6} />
        )
      ) : orders.length === 0 ? (
        <p className="card-none">No orders to show.{isDemo ? " A demo's orders go after two hours." : ""}</p>
      ) : (
        <ul className="order-list" ref={list}>
          {orders.map((order) => (
            <OrderLine key={`${order.number} ${order.createdAt}`} order={order} now={now} />
          ))}
        </ul>
      )}
      {!more.data && orders && orders.length >= FIRST ? (
        <>
          {more.problem ? <LoadError>The orders before these could not be read. {more.problem}</LoadError> : null}
          <button type="button" className="card-more" aria-disabled={more.busy || undefined} onClick={() => (more.problem ? more.reload() : setWantsMore(true))} data-testid="more-orders">
            {more.busy ? "Reading…" : more.problem ? "Try again" : `Show more, up to ${MOST}`}
          </button>
        </>
      ) : null}
      <ReadAt at={shown.readAt} busy={shown.busy} onAgain={shown.reload} what="the orders" />
    </Card>
  );
}

function OrderLine({ order, now }: { order: Order; now: number }) {
  const today = londonDay(order.createdAt) === londonDay(now);
  return (
    <li tabIndex={-1} data-testid="order">
      <strong className="order-number">{orderLabel(order.number)}</strong>
      <span className="order-state">
        <StateWord mark={orderMark(order.status)} />
      </span>
      <span className="order-way">
        {orderWay(order)}, {paidWords(order.payment).toLowerCase()}
      </span>
      <time className="order-time" dateTime={order.createdAt}>
        {today ? clock(order.createdAt) : `${shortDay(order.createdAt, now)}, ${clock(order.createdAt)}`}
      </time>
      <strong className="order-total">{money(order.totalPence)}</strong>
    </li>
  );
}
