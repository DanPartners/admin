"use client";

import { makeTestShop } from "@/lib/api";
import { newTestShopInput } from "@/lib/format";
import { notices } from "@/lib/notices";
import { resetKey } from "@/lib/sent-links";
import { useAdmin } from "./admin-context";
import { linkMade } from "./asks";
import { ShopFields } from "./new-demo";
import { SideSheet } from "./side-sheet";
import { SelectField, TextField } from "./ui";
import { useNewShop } from "./use-new-shop";

/**
 * A real shop to try Dan with as an owner would (DAN-160). Its password link is
 * handled like any other: a line when the cloud has emailed it, else it is shown
 * until Dan has copied it.
 */
export function NewTestShop() {
  const { actions } = useAdmin();
  const form = useNewShop(newTestShopInput, async (token, input) => {
    const { shop, passwordLink } = await makeTestShop(token, input);
    const note = `For ${passwordLink.email} to choose a password. It works once, for 24 hours, and is not shown again.`;
    const { say, show } = linkMade(passwordLink, resetKey(shop.id), `${shop.name} is made`, note);
    return {
      shop,
      tell() {
        if (show) actions.show("new-test-shop-link", show);
        else notices.say(`${shop.name} is made. ${say}`);
      },
    };
  });
  return (
    <SideSheet {...form.sheet} title="New test shop" action="Make the test shop" doing="Making it…" testId="new-test-shop">
      <p className="text-ink-soft">
        A real shop, to try Dan with as an owner would: a copy of a demo, with its kind of shop, menu, photos and settings, and no orders. It is marked Test and
        left out of Home&apos;s numbers.
      </p>
      <ShopFields form={form} testId="test-shop" />
      <SelectField
        label="Plan"
        name="plan"
        value={form.input.plan}
        onChange={(event) => form.change({ plan: event.target.value === "PRO" ? "PRO" : "BASIC" })}
        data-testid="test-shop-plan"
      >
        <option value="BASIC">Dan Basic</option>
        <option value="PRO">Dan Pro</option>
      </SelectField>
      <TextField
        label="Owner's email"
        name="ownerEmail"
        type="email"
        hint="One that no shop has yet. It gets an email to choose a password."
        value={form.input.ownerEmail}
        onChange={(event) => form.change({ ownerEmail: event.target.value })}
        problem={form.wrongIn("ownerEmail")}
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        data-testid="test-shop-ownerEmail"
      />
    </SideSheet>
  );
}
