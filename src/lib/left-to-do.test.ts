import { describe, expect, it } from "vitest";
import { leftWords, parseLeftToDo, type LeftToDo } from "./left-to-do";

const LEFT: LeftToDo = { shop: "Lotus House", at: "2026-12-24T12:00:00Z", stripe: true, domains: ["order.lotus.example"] };

describe("what is left to do after a shop was removed", () => {
  it("is what Dan cannot do for it: Stripe and Vercel", () => {
    expect(leftWords(LEFT)).toEqual(["Its Stripe account is still there. Close it in Stripe if it should go too.", "Take order.lotus.example out of the ordering site's project in Vercel (Settings, Domains)."]);
    expect(leftWords({ ...LEFT, stripe: false, domains: [] })).toEqual([]);
  });

  it("is read back as it was kept, and nothing else is", () => {
    expect(parseLeftToDo(JSON.stringify([LEFT, { shop: "Half" }, null]))).toEqual([LEFT]);
    expect([parseLeftToDo(null), parseLeftToDo("{"), parseLeftToDo('{"shop":"x"}')]).toEqual([[], [], []]);
  });
});
