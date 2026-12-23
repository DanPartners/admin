"use client";

import Link from "next/link";
import { useState } from "react";
import { createDemoShop, getDemoShops, remakeBuiltInDemos, removeDemoShop, setDemoSubdomain, type DemoShop } from "@/lib/api";
import { newDemoInput, when } from "@/lib/format";
import { ActionButton, ActionMenu } from "./action";
import { PlusIcon } from "./icons";
import { OpenAsOwner } from "./open-as-owner";
import { Cell, ColumnNames, Empty, Loading, PageTitle, Pill, Problem, SelectField, TextField } from "./ui";
import { useLoad } from "./use-load";

/** The demos the cloud makes again when they are missing (the cloud's src/demos.rs): at its next start, or with Make the built-in demos again. */
const MADE_BY_THE_CLOUD = [
  { address: "demo", name: "Takoyaki Party" },
  { address: "pearl-party", name: "Pearl Party" },
  { address: "mill-lane", name: "Mill Lane Café" },
  { address: "the-oak-room", name: "The Oak Room" },
  { address: "elm-and-co", name: "Elm & Co" },
];

const EMPTY = { addressName: "", name: "", nameZh: "", from: "" };

/** One row, and the names over the columns: a grid of the same columns from laptop width. */
const COLUMNS = "lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1.4fr)_3rem_9rem_13rem] lg:gap-x-4";

/** Demo shops (DAN-105): every demo, its own address (DAN-121), a new one copied from a demo, and removing one. */
export function DemosView() {
  const { data, problem, reload, admin } = useLoad(getDemoShops);
  const missing = data ? MADE_BY_THE_CLOUD.filter((demo) => !data.some((shop) => shop.addressName === demo.address)) : [];
  return (
    <>
      <PageTitle
        title="Demo shops"
        lede="Shops anyone can order from, and whose dashboard anyone can open without a password. Their orders go after two hours. They are left out of the shop list and the counts."
        action={data ? <NewDemo demos={data} token={admin.token} reload={reload} /> : null}
      />
      <Problem>{problem}</Problem>
      {data ? (
        <>
          {missing.length > 0 ? (
            <section className="mb-section notice-warn flex flex-wrap items-center justify-between gap-x-4 gap-y-3" data-testid="remake-demos">
              <div className="min-w-0 flex-1 basis-72">
                <h2 className="type-sub">{missing.length === 1 ? "A built-in demo is missing" : "Built-in demos are missing"}</h2>
                <p>
                  {missing.map((demo) => `${demo.name} (${demo.address})`).join(", ")}. The cloud makes {missing.length === 1 ? "it" : "them"} again the next time it starts, or now from here.
                </p>
              </div>
              <ActionButton
                label="Make the built-in demos again"
                title="Make the built-in demos again?"
                body={
                  <p>
                    Makes {missing.map((demo) => demo.name).join(", ")} again, as {missing.length === 1 ? "it" : "they"} first came, with no orders. Demos that are there are left as they are. It is recorded in the activity log.
                  </p>
                }
                confirm="Make them"
                run={async () => void (await remakeBuiltInDemos(admin.token))}
                onDone={reload}
                testId="remake-demos-button"
              />
            </section>
          ) : null}

          {data.length === 0 ? (
            <Empty testId="no-demos">There are no demo shops. The cloud makes the built-in ones the next time it starts.</Empty>
          ) : (
            <>
              <ColumnNames className={COLUMNS} names={[{ name: "Shop" }, { name: "Own address" }, { name: "Today", end: true }, { name: "Made" }]} />
              <ul className="list-card" data-testid="demo-list">
                {data.map((shop) => (
                  <DemoRow key={shop.id} shop={shop} token={admin.token} reload={reload} />
                ))}
              </ul>
            </>
          )}
        </>
      ) : problem ? null : (
        <Loading />
      )}
    </>
  );
}

/** A new demo, copied from one that is there: a button that opens the form (DAN-226). */
function NewDemo({ demos, token, reload }: { demos: DemoShop[]; token: string; reload: () => void }) {
  const [form, setForm] = useState(EMPTY);
  // The demo to copy: Dan's pick, or Takoyaki Party (`demo`) until then.
  const from = form.from || (demos.find((shop) => shop.addressName === "demo") ?? demos[0])?.addressName || "";
  const input = newDemoInput({ ...form, from });
  const field = (key: "addressName" | "name" | "nameZh", label: string, hint: string, placeholder: string) => (
    <TextField
      label={label}
      hint={hint}
      placeholder={placeholder}
      value={form[key]}
      onChange={(e) => setForm({ ...form, [key]: e.target.value })}
      name={key}
      lang={key === "nameZh" ? "zh-Hant" : undefined}
      autoComplete="off"
      autoCapitalize={key === "addressName" ? "none" : undefined}
      data-testid={`demo-${key}`}
    />
  );
  return (
    <ActionButton
      label="New demo shop"
      icon={<PlusIcon />}
      title="New demo shop"
      body={
        <div className="space-y-stack" data-testid="new-demo">
          <p>
            A copy of a demo: its menu, options and extras, charges and discounts, allergens, colour, logo, ordering settings and photos, with no orders and no activity. Anyone can then order from it and open its dashboard as a visitor. It is recorded in
            the activity log.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {field("name", "Name", "In English.", "Lotus Kitchen")}
            {field("nameZh", "Name in Chinese", "May be left empty.", "蓮花小廚")}
            {field("addressName", "Address name", "3 to 40 lowercase letters, digits or hyphens, checked like any shop's.", "lotus")}
            <SelectField label="Demo to copy" value={from} onChange={(e) => setForm({ ...form, from: e.target.value })} name="from" data-testid="demo-from">
              {demos.map((shop) => (
                <option key={shop.id} value={shop.addressName ?? shop.id}>
                  {shop.name} ({shop.addressName ?? shop.id})
                </option>
              ))}
            </SelectField>
          </div>
        </div>
      }
      confirm="Make the demo shop"
      ready={Boolean(input)}
      run={async () => {
        if (!input) throw new Error("Give it an address name and a name.");
        await createDemoShop(token, input);
      }}
      onDone={() => {
        setForm(EMPTY);
        reload();
      }}
      testId="create-demo"
    />
  );
}

function DemoRow({ shop, token, reload }: { shop: DemoShop; token: string; reload: () => void }) {
  const address = shop.addressName ?? shop.id;
  const madeByTheCloud = MADE_BY_THE_CLOUD.some((demo) => demo.address === address);
  return (
    <li className={`grid items-center gap-x-3 gap-y-2 py-3 ${COLUMNS}`} data-testid="demo-row" data-shop={address}>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 lg:justify-start">
        <Link href={`/shops/${encodeURIComponent(address)}`} className="group flex min-h-control min-w-0 flex-col justify-center">
          <span className="font-semibold wrap-anywhere group-hover:underline group-hover:underline-offset-4">{shop.name}</span>
          <span className="font-mono text-sm wrap-anywhere text-ink-soft">{address}</span>
        </Link>
        {madeByTheCloud ? <Pill>Built in</Pill> : null}
      </div>
      <OwnAddress shop={shop} token={token} reload={reload} />
      <dl className="flex flex-wrap gap-x-5 gap-y-1 lg:contents">
        <Cell label="Orders today" testId="demo-orders-today" end>
          {shop.ordersToday}
        </Cell>
        <Cell label="Made">{when(shop.createdAt)}</Cell>
      </dl>
      <div className="flex items-center gap-2 lg:justify-end">
        <OpenAsOwner token={token} shop={shop} />
        <ActionMenu
          label={`More for ${shop.name}`}
          actions={[
            {
              label: "Remove",
              danger: true,
              title: `Remove ${shop.name}?`,
              body: (
                <>
                  <p>Deletes {shop.name} for good: its orders, menu, settings and photos. Its address stops working at once. This cannot be undone.</p>
                  {madeByTheCloud ? <p>It is a built-in demo: you can make it again, as it first was, from this page, and the cloud makes it again the next time it starts.</p> : null}
                </>
              ),
              confirm: `Yes, remove ${shop.name}`,
              run: async () => void (await removeDemoShop(token, shop.id)),
              onDone: reload,
              testId: "remove-demo",
            },
          ]}
        />
      </div>
    </li>
  );
}

/**
 * A demo's own <address>.dan.partners (DAN-121): a demo keeps it whatever
 * its plan, and only Dan switches it. Its links and QR codes keep using its
 * main address, which is order.dan.partners unless its owner changed it.
 */
function OwnAddress({ shop, token, reload }: { shop: DemoShop; token: string; reload: () => void }) {
  const host = shop.subdomainAddress.replace(/^https?:\/\//, "");
  const on = shop.subdomain;
  return (
    <div className="flex min-w-0 items-center gap-3" data-testid="demo-own-address" data-on={on ? "true" : "false"}>
      <ActionButton
        label={`${host}, own address for ${shop.name}`}
        switchOn={on}
        title={on ? `Switch off ${host}?` : `Switch on ${host}?`}
        body={
          on ? (
            <p>
              {host} stops working at once. Its order.dan.partners address keeps working. If {host} was its main address, its links and QR codes go back to order.dan.partners. It is recorded in the activity log.
            </p>
          ) : (
            <p>
              Anyone can then order from {shop.name} at {host} as well. Its links and QR codes keep using its main address. A demo keeps its own address whatever its plan. It is recorded in the activity log.
            </p>
          )
        }
        confirm={on ? "Switch it off" : "Switch it on"}
        run={async () => void (await setDemoSubdomain(token, shop.id, !on))}
        onDone={reload}
        testId="demo-own-address-switch"
      />
      {on ? (
        <a href={shop.subdomainAddress} target="_blank" rel="noreferrer" className="flex min-h-control min-w-0 items-center text-link font-mono text-sm wrap-anywhere" data-testid="demo-own-address-link">
          {host}
        </a>
      ) : (
        <span className="min-w-0 font-mono text-sm wrap-anywhere text-ink-soft">{host}</span>
      )}
    </div>
  );
}
