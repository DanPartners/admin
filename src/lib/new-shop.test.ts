import { describe, expect, it } from "vitest";
import { newDemoInput, newTestShopInput } from "./format";
import { filledIn, isTyped, missingIn, NEW_SHOP, refusedField, refusedWords, type NewShopForm } from "./new-shop";

const DEMOS = [
  { id: "d1", addressName: "elm-and-co" },
  { id: "d0", addressName: "demo" },
  { id: "d9", addressName: null },
];
const form = (more: Partial<NewShopForm>): NewShopForm => ({ ...NEW_SHOP, ...more });

describe("what the app fills in", () => {
  it("makes the address name and the email from the name", () => {
    expect(filledIn(form({ name: "Lotus Kitchen" }), DEMOS)).toEqual({
      from: "demo",
      name: "Lotus Kitchen",
      nameZh: "",
      addressName: "lotus-kitchen",
      plan: "BASIC",
      ownerEmail: "mock+lotus-kitchen@dan.partners",
    });
  });

  it("leaves both empty when nothing usable is left of the name", () => {
    expect(filledIn(form({ name: "測試咖啡店" }), DEMOS)).toMatchObject({ addressName: "", ownerEmail: "" });
  });

  it("leaves what Dan has touched, empty too", () => {
    expect(filledIn(form({ name: "Lotus Kitchen", addressName: "lotus-2" }), DEMOS)).toMatchObject({ addressName: "lotus-2", ownerEmail: "mock+lotus-2@dan.partners" });
    expect(filledIn(form({ name: "Lotus Kitchen", addressName: "" }), DEMOS)).toMatchObject({ addressName: "", ownerEmail: "" });
    expect(filledIn(form({ name: "Lotus Kitchen", ownerEmail: "" }), DEMOS)).toMatchObject({ addressName: "lotus-kitchen", ownerEmail: "" });
  });

  it("makes an email that can be one from an address name that cannot", () => {
    expect(filledIn(form({ addressName: " My Shop " }), DEMOS).ownerEmail).toBe("mock+my-shop@dan.partners");
  });

  it("copies the demo that Dan chose while it is there, else the first built-in one", () => {
    expect(filledIn(form({ from: "elm-and-co" }), DEMOS).from).toBe("elm-and-co");
    expect(filledIn(form({ from: "d9" }), DEMOS).from).toBe("d9");
    expect(filledIn(form({ from: "gone" }), DEMOS).from).toBe("demo");
    expect(filledIn(form({}), DEMOS.slice(0, 1)).from).toBe("elm-and-co");
    expect(filledIn(form({}), []).from).toBe("");
  });
});

describe("before it is sent", () => {
  it("knows whether closing would lose something", () => {
    expect(isTyped(NEW_SHOP)).toBe(false);
    expect(isTyped(form({ from: "elm-and-co", plan: "PRO", name: " " }))).toBe(false);
    expect(isTyped(form({ nameZh: "店" }))).toBe(true);
    expect(isTyped(form({ ownerEmail: "may@" }))).toBe(true);
  });

  it("says what is left out, from the top down", () => {
    const missing = (more: Partial<NewShopForm>, demos = DEMOS) => {
      const input = filledIn(form(more), demos);
      return newTestShopInput(input) ? null : missingIn(input).field;
    };
    expect(missing({}, [])).toBe("from");
    expect(missing({})).toBe("name");
    expect(missing({ name: "店" })).toBe("addressName");
    expect(missing({ name: "店", addressName: "lotus", ownerEmail: "may@" })).toBe("ownerEmail");
    expect(missing({ name: "Lotus" })).toBeNull();
  });

  it("asks no email for a demo", () => {
    expect(newDemoInput(filledIn(form({ name: "Lotus", ownerEmail: "" }), DEMOS))).toEqual({ from: "demo", name: "Lotus", nameZh: "", addressName: "lotus" });
  });
});

describe("what the cloud refuses", () => {
  it("is about one field, or about all of the form", () => {
    expect(refusedField("address_taken")).toBe("addressName");
    expect(refusedField("shop_name")).toBe("name");
    expect(refusedField("email_has_shop")).toBe("ownerEmail");
    expect(refusedField("not_a_demo")).toBe("from");
    expect(refusedField("rate_limited")).toBeNull();
    expect(refusedField("no_answer")).toBeNull();
  });

  it("says it in the cloud's words, but for those it writes to an owner who signs up", () => {
    expect(refusedWords("address_taken", "That address name is taken.")).toBe("That address name is taken.");
    expect(refusedWords("email_has_shop", "This email already has a shop. Sign in instead.")).toBe("This email already has a shop. Give another one.");
  });
});
