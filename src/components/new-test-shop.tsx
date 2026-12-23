"use client";

import { useState } from "react";
import { getDemoShops, makeTestShop, type Plan } from "@/lib/api";
import { emailDeliveryWords, newTestShopInput } from "@/lib/format";
import { ActionButton } from "./action";
import { PlusIcon } from "./icons";
import { Problem, SelectField, TextField } from "./ui";
import { useLoad } from "./use-load";

const EMPTY = { addressName: "", name: "", nameZh: "", from: "", plan: "BASIC" as Plan, ownerEmail: "" };

/**
 * New test shop (DAN-160): a real shop, marked Test and left out of the
 * counts, copied from a demo (which gives it its kind of shop and its menu),
 * on Dan Basic or Dan Pro, for an owner who chooses a password from an email.
 * A button that opens the form (DAN-226).
 */
export function NewTestShop({ onMade }: { onMade: () => void }) {
  const { data, problem, admin } = useLoad(getDemoShops);
  const [form, setForm] = useState(EMPTY);
  // The demo to copy: Dan's pick, or Takoyaki Party (`demo`) until then.
  const from = form.from || (data?.find((shop) => shop.addressName === "demo") ?? data?.[0])?.addressName || "";
  const input = newTestShopInput({ ...form, from });
  const field = (key: "addressName" | "name" | "nameZh" | "ownerEmail", label: string, hint: string, placeholder: string) => (
    <TextField
      label={label}
      hint={hint}
      placeholder={placeholder}
      value={form[key]}
      onChange={(e) => setForm({ ...form, [key]: e.target.value })}
      name={key}
      type={key === "ownerEmail" ? "email" : "text"}
      lang={key === "nameZh" ? "zh-Hant" : undefined}
      autoComplete="off"
      autoCapitalize={key === "addressName" ? "none" : undefined}
      data-testid={`test-shop-${key}`}
    />
  );
  return (
    <ActionButton
      label="New test shop"
      icon={<PlusIcon />}
      title="New test shop"
      body={
        <div className="space-y-stack" data-testid="new-test-shop">
          <p>
            A real shop for trying Dan as an owner would: a copy of a demo, with its kind of shop, menu, photos and settings, and no orders. It is marked Test and left out of the counts. Its owner gets an email to choose a password, and the link is shown
            here once. It is recorded in the activity log.
          </p>
          <Problem>{problem}</Problem>
          <div className="grid gap-4 sm:grid-cols-2">
            {field("name", "Name", "In English.", "Test Cafe")}
            {field("nameZh", "Name in Chinese", "May be left empty.", "測試咖啡店")}
            {field("addressName", "Address name", "3 to 40 lowercase letters, digits or hyphens, checked like any shop's.", "test-cafe")}
            {field("ownerEmail", "Owner email", "An email no shop has. The choose-a-password email goes here.", "mock+test-cafe@dan.partners")}
            <SelectField label="Demo to copy" hint="Gives the test shop its kind of shop and its menu." value={from} onChange={(e) => setForm({ ...form, from: e.target.value })} name="from" data-testid="test-shop-from">
              {(data ?? []).map((shop) => (
                <option key={shop.id} value={shop.addressName ?? shop.id}>
                  {shop.name} ({shop.addressName ?? shop.id})
                </option>
              ))}
            </SelectField>
            <SelectField label="Plan" value={form.plan} onChange={(e) => setForm({ ...form, plan: e.target.value as Plan })} name="plan" data-testid="test-shop-plan">
              <option value="BASIC">Dan Basic</option>
              <option value="PRO">Dan Pro</option>
            </SelectField>
          </div>
        </div>
      }
      confirm="Make the test shop"
      ready={Boolean(input)}
      run={async () => {
        if (!input) throw new Error("Give it an address name, a name and an owner email.");
        const made = await makeTestShop(admin.token, input);
        return {
          label: `${made.shop.name} is made`,
          value: made.passwordLink.link,
          note: `It is at ${made.shop.addressName ?? made.shop.id}. This link is for ${made.passwordLink.email} to choose a password. It works once, for 24 hours.`,
          delivery: emailDeliveryWords(made.passwordLink.emailDelivery),
        };
      }}
      onDone={() => {
        setForm(EMPTY);
        onMade();
      }}
      testId="make-test-shop"
    />
  );
}
