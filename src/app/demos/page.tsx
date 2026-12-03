"use client";

import Link from "next/link";
import { useState } from "react";
import { createDemoShop, getDemoShops, removeDemoShop, type DemoShop } from "@/lib/api";
import { newDemoInput, when } from "@/lib/format";
import { ActionButton } from "@/components/action";
import { OpenAsOwner } from "@/components/open-as-owner";
import { PageTitle, Pill, Problem } from "@/components/ui";
import { useLoad } from "@/components/use-load";

/** The demos the cloud makes again at its next start when they are missing (the cloud's src/demos.rs). */
const MADE_BY_THE_CLOUD = ["demo", "pearl-party", "golden-dragon"];

const EMPTY = { addressName: "", name: "", nameZh: "", from: "" };

/** Demo shops (DAN-105): every demo, a new one copied from a demo, and removing one. */
export default function DemosPage() {
  const { data, problem, reload, admin } = useLoad(getDemoShops);
  const [form, setForm] = useState(EMPTY);
  // The demo to copy: Dan's pick, or Takoyaki Party (`demo`) until then.
  const from = form.from || (data?.find((shop) => shop.addressName === "demo") ?? data?.[0])?.addressName || "";
  const input = newDemoInput({ ...form, from });
  const source = data?.find((shop) => shop.addressName === from);
  const field = (key: "addressName" | "name" | "nameZh", label: string, hint: string, placeholder: string) => (
    <label className="text-sm">
      {label}
      <input
        className="mt-1 block w-full border border-rule bg-paper px-2 py-1.5"
        value={form[key]}
        placeholder={placeholder}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        name={key}
        data-testid={`demo-${key}`}
        autoComplete="off"
      />
      <span className="text-xs text-ink-soft">{hint}</span>
    </label>
  );
  return (
    <>
      <PageTitle title="Demo shops" lede="Shops anyone can order from, and whose dashboard anyone can open without a password. Their orders go after two hours. They are left out of the shop list and the counts." />
      <Problem>{problem}</Problem>
      {data ? (
        <>
          <section className="mb-6 border border-rule bg-paper-raised p-4" data-testid="new-demo">
            <h2 className="mb-1 font-display text-lg font-medium">New demo shop</h2>
            <p className="mb-3 text-sm text-ink-soft">A copy of a demo: its menu, options and extras, charges and discounts, allergens, colour, logo, ordering settings and photos. No orders and no activity.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {field("addressName", "Address name", "3 to 40 lowercase letters, digits or hyphens, checked like any shop's.", "lotus")}
              <label className="text-sm">
                Demo to copy
                <select className="mt-1 block w-full border border-rule bg-paper px-2 py-1.5" value={from} onChange={(e) => setForm({ ...form, from: e.target.value })} name="from" data-testid="demo-from">
                  {data.map((shop) => (
                    <option key={shop.id} value={shop.addressName ?? shop.id}>
                      {shop.name} ({shop.addressName ?? shop.id})
                    </option>
                  ))}
                </select>
              </label>
              {field("name", "Name", "In English.", "Lotus Kitchen")}
              {field("nameZh", "Name in Chinese", "May be left empty.", "蓮花小廚")}
            </div>
            <div className="mt-3">
              <ActionButton
                label="Make the demo shop"
                variant="ink"
                disabled={!input}
                title={input ? `Make ${input.name} at ${input.addressName}?` : "Make the demo shop?"}
                body={
                  <p>
                    A copy of {source?.name ?? from}, with no orders. Anyone can then order from it and open its dashboard as a visitor; you can open it as its owner from here. It is recorded in the activity log.
                  </p>
                }
                confirm="Make it"
                run={async () => {
                  if (!input) throw new Error("Give it an address name and a name.");
                  await createDemoShop(admin.token, input);
                }}
                onDone={() => {
                  setForm(EMPTY);
                  reload();
                }}
                testId="create-demo"
              />
            </div>
          </section>

          {/* relative: the table's hidden "Actions" heading stays inside the scrolling box on a phone. */}
          <div className="relative overflow-x-auto border border-rule">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="bg-paper-deep text-xs tracking-wide text-ink-soft uppercase">
                <tr>
                  <th className="p-2">Shop</th>
                  <th className="p-2 text-right">Orders today</th>
                  <th className="p-2">Made</th>
                  <th className="p-2">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {data.map((shop) => (
                  <DemoRow key={shop.id} shop={shop} token={admin.token} reload={reload} />
                ))}
              </tbody>
            </table>
            {data.length === 0 ? <p className="p-4 text-ink-soft">No demo shops. The cloud makes Takoyaki Party, Pearl Party and Golden Dragon again when it next starts.</p> : null}
          </div>
        </>
      ) : problem ? null : (
        <p className="text-ink-soft">Loading…</p>
      )}
    </>
  );
}

function DemoRow({ shop, token, reload }: { shop: DemoShop; token: string; reload: () => void }) {
  const address = shop.addressName ?? shop.id;
  const madeByTheCloud = MADE_BY_THE_CLOUD.includes(address);
  return (
    <tr className="bg-paper-raised hover:bg-paper" data-testid="demo-row" data-shop={address}>
      <td className="p-2">
        <Link href={`/shops/${encodeURIComponent(address)}`} className="font-display font-medium underline-offset-2 hover:underline">
          {shop.name}
        </Link>
        <span className="block font-mono text-xs text-ink-soft">
          {address}
          {madeByTheCloud ? (
            <span className="ml-2 align-middle">
              <Pill tone="quiet">built in</Pill>
            </span>
          ) : null}
        </span>
      </td>
      <td className="p-2 text-right font-display tabular-nums" data-testid="demo-orders-today">
        {shop.ordersToday}
      </td>
      <td className="p-2 text-xs">{when(shop.createdAt)}</td>
      <td className="p-2">
        <div className="flex flex-wrap justify-end gap-2">
          <OpenAsOwner token={token} shop={shop} />
          <ActionButton
            label="Remove"
            variant="danger"
            title={`Remove ${shop.name}?`}
            body={
              <>
                <p>Deletes {shop.name} for good: its orders, menu, settings and photos. Its address stops working at once. This cannot be undone.</p>
                {madeByTheCloud ? <p className="mt-2">The cloud makes this demo again, as it first was, the next time it starts.</p> : null}
              </>
            }
            confirm={`Yes, remove ${shop.name}`}
            run={async () => void (await removeDemoShop(token, shop.id))}
            onDone={reload}
            testId="remove-demo"
          />
        </div>
      </td>
    </tr>
  );
}
