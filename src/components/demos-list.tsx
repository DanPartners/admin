"use client";

import { Copy, ExternalLink, Link2, Trash2, TriangleAlert } from "lucide-react";
import { useRef } from "react";
import type { DemoShop, Shop } from "@/lib/api";
import { copyAndSay } from "@/lib/copy";
import { counted, listed, shortDay } from "@/lib/format";
import { demoKey } from "@/lib/new-shop";
import { bare, BUILT_IN_DEMOS, missingDemos, orderingPage, shopInItsPlace, shopPath, visitorDashboard } from "@/lib/shop";
import { demoRows, namedOrders, type DemoRow, type ShopSort, type ShopsView } from "@/lib/shops-list";
import type { MenuAction } from "./action-menu";
import { useAdmin } from "./admin-context";
import { openAsOwner, remakeDemos, removeDemo, switchOwnAddress } from "./asks";
import { CopyButton } from "./copy-button";
import { DataTable, type DataColumn } from "./data-table";
import { LoadError } from "./load-error";
import { MoreMenu } from "./more-menu";
import { ReadAt } from "./read-at";
import { RowLink } from "./row-link";
import type { Asked, Empty } from "./shops-list";
import { Button, Pill, Switch } from "./ui";
import { useFocusAfter } from "./use-focus-after";
import type { ListPlace } from "./use-list-place";

const isBuiltIn = (demo: DemoShop) => BUILT_IN_DEMOS.some((built) => built.addressName === demo.addressName);

/**
 * The demo shops (DAN-105): anybody can order from one and look round its
 * dashboard, so what Dan needs here is a link to send. What changes a demo asks
 * first, and what takes it away is behind its round button.
 */
export function DemosList({
  view,
  demos,
  place: { typed, openedId, open },
  onOrder,
  empty,
}: {
  view: ShopsView;
  demos: Asked<DemoShop[]>;
  place: ListPlace;
  onOrder: (next: Pick<ShopsView, "sort" | "dir">) => void;
  empty: Empty;
}) {
  const rows = demos.data && demoRows(demos.data, view, typed);
  return (
    <>
      {demos.problem ? (
        <LoadError busy={demos.busy} onRetry={demos.reload}>
          The demos could not be read{demos.data ? " again" : ""}. {demos.problem}
        </LoadError>
      ) : null}
      {rows || !demos.problem ? (
        <DataTable<DemoRow, ShopSort>
          name="demos"
          label="Demo shops"
          rows={rows}
          columns={columnsOf(open)}
          rowKey={({ demo }) => demo.id}
          rowProps={({ demo }) => ({ "data-testid": "demo-row", "data-shop": demoKey(demo) })}
          order={view}
          orders={namedOrders(view)}
          onOrder={onOrder}
          count={counted(rows?.length ?? 0, "demo")}
          isOld={demos.old}
          empty={empty}
          openedKey={openedId}
          footer={
            <>
              {rows?.length ? (
                <p className="card-note">
                  Anyone can order from a demo, and open its dashboard without a password. Its orders go after two hours, and none of them are in Home&apos;s numbers.
                </p>
              ) : null}
              <ReadAt at={demos.readAt} busy={demos.busy} onAgain={demos.reload} what="the demos" />
            </>
          }
          testId="demo-list"
        />
      ) : null}
    </>
  );
}

/** The cloud makes six demos itself. Dan can take one away, and here he gets it back. */
export function MissingDemos({ demos, shops }: { demos: DemoShop[] | undefined; shops: Shop[] | undefined }) {
  const missing = demos ? missingDemos(demos) : [];
  return missing.length > 0 ? <Missing missing={missing} shops={shops ?? []} /> : null;
}

function Missing({ missing, shops }: { missing: typeof BUILT_IN_DEMOS; shops: Shop[] }) {
  const { actions } = useAdmin();
  const words = useRef<HTMLDivElement>(null);
  useFocusAfter(words, "section");
  const held = missing.flatMap((demo) => {
    const shop = shopInItsPlace(demo, shops);
    return shop ? [{ ...demo, shop }] : [];
  });
  const free = missing.filter((demo) => !held.some((one) => one.addressName === demo.addressName));
  return (
    <section className="page-note" data-testid="missing-demos">
      <TriangleAlert size={18} aria-hidden />
      <div ref={words}>
        <p>
          <strong>
            {listed(missing.map((demo) => demo.name))} {missing.length === 1 ? "is" : "are"} missing.
          </strong>{" "}
          {free.length > 0 ? `The cloud makes ${free.length === 1 ? "this demo" : "these demos"} again when it next starts, or now if you ask.` : null}
        </p>
        {held.map(({ addressName, name, shop }) => (
          <p key={addressName}>
            {shop} has the address name of {name} (<span className="font-mono">{addressName}</span>), so the cloud cannot make {held.length === missing.length ? "it" : "that one"}.
          </p>
        ))}
        {free.length > 0 ? (
          <Button size="sm" className="mt-1 justify-self-start" onClick={() => actions.ask(remakeDemos(free))} data-testid="remake-demos">
            Make the built-in demos again
          </Button>
        ) : null}
      </div>
    </section>
  );
}

function columnsOf(onOpen: (id: string) => void): DataColumn<DemoRow, ShopSort>[] {
  return [
    {
      key: "name",
      header: "Demo",
      sortKey: "name",
      firstDir: "asc",
      render: ({ demo, because }) => (
        <>
          <RowLink href={shopPath(demo)} className="row-name" onClick={() => onOpen(demo.id)}>
            {demo.name}
          </RowLink>
          {isBuiltIn(demo) ? <Pill>Built in</Pill> : null}
          {/* A table has the address in the column beside it. */}
          {because ? <span className={because === demo.addressName ? "row-more in-rows font-mono" : "row-more is-whole"}>{because}</span> : null}
        </>
      ),
    },
    { key: "page", header: "Ordering link", render: ({ demo }) => <OrderingLink demo={demo} /> },
    { key: "own", header: "Own address", className: "in-table", render: ({ demo }) => <OwnAddress demo={demo} /> },
    {
      key: "orders",
      header: "Orders, last 2 hours",
      sortKey: "orders",
      className: "is-number is-extra",
      render: ({ demo: { ordersToday } }) => (
        <>
          <span data-testid="demo-orders-today">{ordersToday.toLocaleString("en-GB")}</span>
          <span className="in-rows"> {ordersToday === 1 ? "order" : "orders"}, last 2 hours</span>
        </>
      ),
    },
    { key: "made", header: "Made", sortKey: "newest", className: "in-table is-extra", render: ({ demo }) => shortDay(demo.createdAt) },
    { key: "more", header: "More", render: ({ demo }) => <DemoMore demo={demo} /> },
  ];
}

/** Where anybody orders from it. In a table it is a link with a small Copy; in rows of two lines there is only the button. */
function OrderingLink({ demo }: { demo: DemoShop }) {
  const page = orderingPage(demo);
  if (!page) return "-";
  const what = `the ordering link of ${demo.name}`;
  return (
    <>
      <span className="row-tools in-table">
        <a href={page} target="_blank" rel="noopener noreferrer" className="row-link">
          {bare(page)}
          <span className="sr-only">, opens in a new tab</span>
        </a>
        <CopyButton value={page} bare what={what} data-testid="copy-link" />
      </span>
      <span className="row-tools in-rows">
        <CopyButton value={page} label="Copy link" what={what} size="sm" />
      </span>
    </>
  );
}

function OwnAddress({ demo }: { demo: DemoShop }) {
  const { actions } = useAdmin();
  return (
    <span className="row-tools">
      <Switch
        on={demo.subdomain}
        label={`${bare(demo.subdomainAddress)}, the own address of ${demo.name}`}
        onClick={() => actions.ask(switchOwnAddress(demo))}
        testId="demo-own-address-switch"
      />
    </span>
  );
}

/** What is not needed every day. A row of two lines has no room for the switch, so that is here too. */
function DemoMore({ demo }: { demo: DemoShop }) {
  const { actions } = useAdmin();
  const tools = useRef<HTMLSpanElement>(null);
  useFocusAfter(tools, "tr");
  const more: MenuAction[] = [
    { label: "Open as owner", icon: ExternalLink, onChoose: () => actions.ask(openAsOwner(demo)), testId: "open-support" },
    { label: "Copy the dashboard link for a visitor", icon: Copy, onChoose: () => void copyAndSay(visitorDashboard(demo), `The link to ${demo.name}'s dashboard is copied. It opens with no password.`), testId: "copy-visitor" },
    { label: `Switch ${demo.subdomain ? "off" : "on"} its own address`, icon: Link2, onChoose: () => actions.ask(switchOwnAddress(demo)), testId: "demo-own-address" },
    { label: "Remove this demo", icon: Trash2, onChoose: () => actions.ask(removeDemo(demo)), apart: true, danger: true, testId: "remove-demo" },
  ];
  return (
    <span ref={tools} className="row-tools">
      <MoreMenu label={`More for ${demo.name}`} actions={more} />
    </span>
  );
}
