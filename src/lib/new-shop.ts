import type { DemoShop, NewTestShop } from "./api";
import { addressNameOf, BUILT_IN_DEMOS } from "./shop";

/*
 * What is in the two forms that make a shop from a demo (DAN-227): a test shop,
 * and one more demo. The app fills some of it in, and says what is left out
 * (`newDemoInput`, `newTestShopInput`). The rest is the cloud's to refuse, and
 * this says which field it means.
 */

/** Null: Dan has not touched that field, so the app fills it in. */
export type NewShopForm = Omit<NewTestShop, "addressName" | "ownerEmail"> & { addressName: string | null; ownerEmail: string | null };

export const NEW_SHOP: NewShopForm = { from: "", name: "", nameZh: "", addressName: null, plan: "BASIC", ownerEmail: null };

/** What a demo goes by in the form and in the cloud's answer to it. */
export function demoKey(demo: Pick<DemoShop, "id" | "addressName">): string {
  return demo.addressName ?? demo.id;
}

/**
 * The form with what the app fills in: the first built-in demo, an address name
 * made of the name, and an email of Dan's own made of that. Once Dan has touched
 * a field it stays as he left it, empty too.
 */
export function filledIn(form: NewShopForm, demos: Pick<DemoShop, "id" | "addressName">[] = []): NewTestShop {
  const known = [form.from, BUILT_IN_DEMOS[0].addressName, ...demos.map(demoKey)].find((key) => demos.some((demo) => demoKey(demo) === key));
  const addressName = form.addressName ?? addressNameOf(form.name);
  const box = addressName.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-");
  return { ...form, from: known ?? "", addressName, ownerEmail: form.ownerEmail ?? (box ? `mock+${box}@dan.partners` : "") };
}

/** Whether closing the form would lose something that Dan typed. */
export function isTyped({ name, nameZh, addressName, ownerEmail }: NewShopForm): boolean {
  return [name, nameZh, addressName, ownerEmail].some((text) => text?.trim());
}

/** Something that is wrong with one field of the form, or with all of it. */
export type NewShopProblem = { text: string; field: keyof NewTestShop | null };

/** Why a form that is not ready cannot be sent: the first thing that is left out, from the top down. */
export function missingIn(input: NewTestShop): NewShopProblem {
  if (!input.from) return { field: "from", text: "There is no demo to copy yet." };
  if (!input.name.trim()) return { field: "name", text: "Give it a name." };
  if (!input.addressName.trim()) return { field: "addressName", text: "Give it an address name." };
  return { field: "ownerEmail", text: "Give the whole email." };
}

/** The field that a refusal of the cloud is about, by its code (its src/admin.rs, src/demos.rs and src/store.rs). */
const REFUSED: [keyof NewTestShop, string[]][] = [
  ["addressName", ["address_taken", "address_name", "address_reserved"]],
  ["name", ["shop_name"]],
  ["ownerEmail", ["email", "email_has_shop"]],
  ["from", ["not_a_demo", "not_set_up", "not_found"]],
];

/** Null when it is about all of the form, as when the cloud did not answer. */
export function refusedField(code: string): keyof NewTestShop | null {
  return REFUSED.find(([, codes]) => codes.includes(code))?.[0] ?? null;
}

/** The cloud's own words, but for those it writes to an owner who signs up: "Sign in instead" is nothing that Dan can do here. */
export function refusedWords(code: string, said: string): string {
  return code === "email_has_shop" ? "This email already has a shop. Give another one." : said;
}
