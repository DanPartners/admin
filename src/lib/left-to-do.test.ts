import { describe, expect, it } from "vitest";
import { leftWords, parseLeftToDo, type LeftToDo } from "./left-to-do";

const LEFT: LeftToDo = { shop: "Lotus House", at: "2026-12-24T12:00:00Z", stripe: true, domains: ["order.lotus.example"] };

const NOBODY = { shops: [{ name: "Kam Fung", domains: ["order.kamfung.example"] }], requests: [{ domain: "order.lotus.example", status: "refused" as const, shopName: "Kam Fung" }] };

describe("what is left to do after a shop was removed", () => {
  it("is what Dan cannot do for it: Stripe and Vercel", () => {
    expect(leftWords(LEFT, NOBODY)).toEqual([
      "Its Stripe account is still there. Close it in Stripe if it should go too.",
      "Take order.lotus.example out of the ordering site's project in Vercel (Settings, Domains).",
    ]);
    expect(leftWords({ ...LEFT, stripe: false, domains: [] }, NOBODY)).toEqual([]);
    // Ready to connect: only Dan knows whether it is in Vercel already.
    expect(leftWords({ ...LEFT, stripe: false, domains: [], maybe: ["order.mei.example"] }, NOBODY)).toEqual(["If you had added order.mei.example in Vercel, take it out there too."]);
  });

  it("is not to take a domain from the shop that has it now", () => {
    const left = { ...LEFT, stripe: false };
    const leave = ["Leave order.lotus.example in Vercel: Kam Fung has it now."];
    expect(leftWords(left, { shops: [{ name: "Kam Fung", domains: ["order.lotus.example"] }], requests: [] })).toEqual(leave);
    expect(leftWords(left, { shops: [], requests: [{ domain: "order.lotus.example", status: "ready", shopName: "Kam Fung" }] })).toEqual(leave);
    // Nobody knows while the shops cannot be read.
    expect(leftWords(left, null)).toEqual(["Take order.lotus.example out of the ordering site's project in Vercel (Settings, Domains), unless another shop has it now."]);
  });

  it("is read back as it was kept, and nothing else is", () => {
    expect(parseLeftToDo(JSON.stringify([LEFT, { shop: "Half" }, null]))).toEqual([LEFT]);
    expect([parseLeftToDo(null), parseLeftToDo("{"), parseLeftToDo('{"shop":"x"}')]).toEqual([[], [], []]);
  });
});
