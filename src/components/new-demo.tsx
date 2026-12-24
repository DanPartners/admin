"use client";

import { createDemoShop } from "@/lib/api";
import { newDemoInput } from "@/lib/format";
import { demoKey } from "@/lib/new-shop";
import { notices } from "@/lib/notices";
import { bare, orderingPage } from "@/lib/shop";
import { demoRows } from "@/lib/shops-list";
import { LoadError } from "./load-error";
import { SideSheet } from "./side-sheet";
import { SelectField, TextField } from "./ui";
import { useNewShop, type NewShop } from "./use-new-shop";

/** One more demo, copied from one that is there (DAN-105). */
export function NewDemo() {
  const form = useNewShop(newDemoInput, async (token, input) => {
    const shop = await createDemoShop(token, input);
    return { shop, tell: () => notices.say(`${shop.name} is made. Anyone can order from it now.`) };
  });
  return (
    <SideSheet {...form.sheet} title="New demo shop" action="Make the demo" doing="Making it…" testId="new-demo">
      <p className="text-ink-soft">
        A copy of a demo: its menu, photos, colours and settings, with no orders. Anyone can then order from it, and open its dashboard as a visitor.
      </p>
      <ShopFields form={form} testId="demo" />
    </SideSheet>
  );
}

/** What every shop that is made from a demo needs. The address name follows the name until Dan writes his own. */
export function ShopFields({ form: { input, demos, change, wrongIn }, testId }: { form: NewShop; testId: "demo" | "test-shop" }) {
  const addressName = input.addressName.trim().toLowerCase();
  const page = /^[a-z0-9-]{3,40}$/.test(addressName) ? orderingPage({ addressName }) : null;
  const known = demoRows(demos.data ?? [], { sort: "name", dir: "asc" }, "");
  return (
    <>
      {demos.problem && !demos.data ? (
        <LoadError busy={demos.busy} onRetry={demos.reload}>
          The demos could not be read, and one of them has to be copied. {demos.problem}
        </LoadError>
      ) : demos.data?.length === 0 ? (
        <p className="notice-warn">There is no demo to copy. On the Demo tab you can make the built-in ones again.</p>
      ) : null}
      <SelectField
        label="Demo to copy"
        name="from"
        value={input.from}
        onChange={(event) => change({ from: event.target.value })}
        disabled={known.length === 0}
        problem={wrongIn("from")}
        data-autofocus
        data-testid={`${testId}-from`}
      >
        {known.length > 0 ? null : <option value="">{demos.data || demos.problem ? "None yet" : "Reading the demos…"}</option>}
        {known.map(({ demo }) => (
          <option key={demo.id} value={demoKey(demo)}>
            {demo.name} ({demoKey(demo)})
          </option>
        ))}
      </SelectField>
      <TextField
        label="Name"
        name="name"
        value={input.name}
        onChange={(event) => change({ name: event.target.value })}
        problem={wrongIn("name")}
        maxLength={80}
        autoComplete="off"
        autoCapitalize="words"
        data-testid={`${testId}-name`}
      />
      <TextField
        label="Name in Chinese, may be left empty"
        name="nameZh"
        lang="zh-Hant"
        value={input.nameZh}
        onChange={(event) => change({ nameZh: event.target.value })}
        maxLength={80}
        autoComplete="off"
        data-testid={`${testId}-nameZh`}
      />
      <TextField
        label="Address name"
        name="addressName"
        hint={page ? `It takes orders at ${bare(page)}.` : "3 to 40 lowercase letters, digits or hyphens."}
        mono
        value={input.addressName}
        onChange={(event) => change({ addressName: event.target.value })}
        problem={wrongIn("addressName")}
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        data-testid={`${testId}-addressName`}
      />
    </>
  );
}
