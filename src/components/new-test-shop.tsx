"use client";

import { useState } from "react";
import { getDemoShops, makeTestShop, type Plan } from "@/lib/api";
import { emailDeliveryWords, newTestShopInput } from "@/lib/format";
import { ActionButton } from "./action";
import { Problem } from "./ui";
import { useLoad } from "./use-load";

const EMPTY = { addressName: "", name: "", nameZh: "", from: "", plan: "BASIC" as Plan, ownerEmail: "" };

/**
 * New test shop (DAN-160): a real shop, marked Test and left out of the
 * counts, copied from a demo (which gives it its kind of shop and its menu),
 * on Dan Basic or Dan Pro, for an owner who chooses a password from an email.
 */
export function NewTestShop({ onMade }: { onMade: () => void }) {
  const { data, problem, admin } = useLoad(getDemoShops);
  const [form, setForm] = useState(EMPTY);
  // The demo to copy: Dan's pick, or Takoyaki Party (`demo`) until then.
  const from = form.from || (data?.find((shop) => shop.addressName === "demo") ?? data?.[0])?.addressName || "";
  const input = newTestShopInput({ ...form, from });
  const source = data?.find((shop) => shop.addressName === from);
  const field = (key: "addressName" | "name" | "nameZh" | "ownerEmail", label: string, hint: string, placeholder: string) => (
    <label className="text-sm">
      {label}
      <input
        className="mt-1 block w-full border border-rule bg-paper px-2 py-1.5"
        value={form[key]}
        placeholder={placeholder}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        name={key}
        type={key === "ownerEmail" ? "email" : "text"}
        data-testid={`test-shop-${key}`}
        autoComplete="off"
      />
      <span className="text-xs text-ink-soft">{hint}</span>
    </label>
  );
  return (
    <section className="mt-6 border border-rule bg-paper-raised p-4" data-testid="new-test-shop">
      <h2 className="mb-1 font-display text-lg font-medium">New test shop</h2>
      <p className="mb-3 text-sm text-ink-soft">
        A real shop for trying Dan as an owner would: a copy of a demo, with its kind of shop, menu, photos and settings, and no orders. It is marked Test and left out of the counts. Its owner gets an email to choose a password.
      </p>
      <Problem>{problem}</Problem>
      {data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {field("addressName", "Address name", "3 to 40 lowercase letters, digits or hyphens, checked like any shop's.", "test-cafe")}
            <label className="text-sm">
              Demo to copy
              <select className="mt-1 block w-full border border-rule bg-paper px-2 py-1.5" value={from} onChange={(e) => setForm({ ...form, from: e.target.value })} name="from" data-testid="test-shop-from">
                {data.map((shop) => (
                  <option key={shop.id} value={shop.addressName ?? shop.id}>
                    {shop.name} ({shop.addressName ?? shop.id})
                  </option>
                ))}
              </select>
              <span className="text-xs text-ink-soft">Gives the test shop its kind of shop and its menu.</span>
            </label>
            {field("name", "Name", "In English.", "Test Cafe")}
            {field("nameZh", "Name in Chinese", "May be left empty.", "測試咖啡店")}
            <label className="text-sm">
              Plan
              <select className="mt-1 block w-full border border-rule bg-paper px-2 py-1.5" value={form.plan} onChange={(e) => setForm({ ...form, plan: e.target.value as Plan })} name="plan" data-testid="test-shop-plan">
                <option value="BASIC">Dan Basic</option>
                <option value="PRO">Dan Pro</option>
              </select>
            </label>
            {field("ownerEmail", "Owner email", "An email no shop has. The choose-a-password email goes here.", "mock+test-cafe@dan.partners")}
          </div>
          <div className="mt-3">
            <ActionButton
              label="Make the test shop"
              variant="ink"
              disabled={!input}
              title={input ? `Make ${input.name} at ${input.addressName}?` : "Make the test shop?"}
              body={
                <p>
                  A copy of {source?.name ?? from}, on {input?.plan === "PRO" ? "Dan Pro" : "Dan Basic"}, owned by {input?.ownerEmail ?? "its owner"}. The cloud emails them a link to choose a password, and the link is shown here once. It is recorded in the activity
                  log.
                </p>
              }
              confirm="Make it"
              run={async () => {
                if (!input) throw new Error("Give it an address name, a name and an owner email.");
                const made = await makeTestShop(admin.token, input);
                return {
                  label: "Password link",
                  value: made.passwordLink.link,
                  note: `${made.shop.name} is at ${made.shop.addressName ?? made.shop.id}. For ${made.passwordLink.email} to choose a password. Works once, for 24 hours.`,
                  delivery: emailDeliveryWords(made.passwordLink.emailDelivery),
                };
              }}
              onDone={() => {
                setForm(EMPTY);
                onMade();
              }}
              testId="make-test-shop"
            />
          </div>
        </>
      ) : problem ? null : (
        <p className="text-sm text-ink-soft">Loading…</p>
      )}
    </section>
  );
}
