import { describe, expect, it, vi } from "vitest";
import { AiError } from "./ai-error";
import { CARD, cloudStandIn, asks, TOOLS } from "./stand-ins";
import { ANSWER_MAX, confirmed, readCall, resultOf, setOf, settle, toolsForModel } from "./tools";

/** Turns the text after it, so that `gnp.exe` reads as `exe.png`. */
const TURN = "\u202E";

describe("confirm is not the model's to give", () => {
  it("is in no schema that a model gets", () => {
    const given = toolsForModel(TOOLS);
    expect(JSON.stringify(given)).not.toContain("confirm");
    expect(given.map(({ name }) => name)).toEqual(["get_shop", "overview", "suspend_shop"]);
    expect(given[2].inputSchema).toEqual({ type: "object", properties: { shop: { type: "string" } }, required: ["shop"], additionalProperties: false });
    // What only the cloud and Dan need does not go along either.
    expect(Object.keys(given[0])).toEqual(["name", "description", "inputSchema"]);
  });

  it("is taken out of what a model says", async () => {
    const call = readCall(asks("suspend_shop", { shop: "lotus-house", confirm: CARD.seal }), TOOLS);
    expect(call.args).toEqual({ shop: "lotus-house" });
    const cloud = cloudStandIn();
    await expect(settle([call], cloud)).resolves.toEqual({ results: [], waiting: [{ call, card: CARD }] });
    expect(cloud.call).toHaveBeenCalledWith("suspend_shop", { shop: "lotus-house" });
  });

  it("goes in only once Dan has said yes, as the card's own seal", async () => {
    const cloud = cloudStandIn({ call: vi.fn(async () => ({ text: "Suspended.", isError: false })) });
    // Whatever the browser sends as `confirm` in the arguments counts for nothing.
    await expect(confirmed({ call: asks("suspend_shop", { shop: "lotus-house", confirm: "true" }, "c1"), seal: CARD.seal }, cloud)).resolves.toEqual({
      result: { id: "c1", name: "suspend_shop", text: "Suspended.", isError: false },
    });
    expect(cloud.call).toHaveBeenCalledWith("suspend_shop", { shop: "lotus-house", confirm: CARD.seal });
  });

  it("gives back the new card when the change would be another one by now", async () => {
    const now = { ...CARD, title: "Suspend Lotus House Soho", seal: "b".repeat(64) };
    const cloud = cloudStandIn({ call: vi.fn(async () => ({ card: now })) });
    await expect(confirmed({ call: asks("suspend_shop", { shop: "lotus-house" }), seal: CARD.seal }, cloud)).resolves.toEqual({ card: now });
  });
});

describe("a model's call", () => {
  it("has the cloud's name for the tool, and says whether it changes something", () => {
    expect(readCall(asks("get_shop", { shop: "x" }, "c1"), TOOLS)).toEqual({ id: "c1", name: "get_shop", args: { shop: "x" }, title: "Get a shop", changes: false });
    expect(readCall(asks("suspend_shop", { shop: "x" }, "c1"), TOOLS)).toMatchObject({ title: "Suspend a shop", changes: true });
  });

  it("never runs when there is no such tool, or its arguments could not be read", async () => {
    const cloud = cloudStandIn();
    const unknown = readCall(asks("drop_everything"), TOOLS);
    const unread = readCall({ ...asks("suspend_shop"), problem: "The arguments could not be read." }, TOOLS);
    const { results, waiting } = await settle([unknown, unread], cloud);
    expect(results).toEqual([
      { id: unknown.id, name: "drop_everything", text: "There is no tool called drop_everything.", isError: true },
      { id: unread.id, name: "suspend_shop", text: "The arguments could not be read.", isError: true },
    ]);
    expect(waiting).toEqual([]);
    expect(cloud.call).not.toHaveBeenCalled();
  });

  it("holds no mark that would show Dan other words than the cloud gets", () => {
    const { args } = readCall(asks("draft_shop_menu", { menu: [{ [`na${TURN}me`]: `Lo${TURN}tus`, price: 5 }], isNew: true, note: null }), TOOLS);
    expect(args).toEqual({ menu: [{ name: "Lotus", price: 5 }], isNew: true, note: null });
  });
});

describe("what comes of the calls", () => {
  it("stays in the order that they were asked for", async () => {
    const wait: Record<string, number> = { first: 20, second: 10, third: 0 };
    const cloud = cloudStandIn({
      call: vi.fn(async (_name, { shop }) => {
        await new Promise((done) => setTimeout(done, wait[shop as string]));
        return { text: String(shop), isError: false };
      }),
    });
    const calls = Object.keys(wait).map((shop) => readCall(asks("get_shop", { shop }, shop), TOOLS));
    const { results } = await settle(calls, cloud);
    expect(results.map(({ text }) => text)).toEqual(["first", "second", "third"]);
  });

  it("is a few at a time, however many are asked for", async () => {
    let now = 0;
    let most = 0;
    const cloud = cloudStandIn({
      call: vi.fn(async () => {
        most = Math.max(most, ++now);
        await new Promise((done) => setTimeout(done, 1));
        now -= 1;
        return { text: "", isError: false };
      }),
    });
    const calls = Array.from({ length: 40 }, (_, at) => readCall(asks("get_shop", { shop: "x" }, `c${at}`), TOOLS));
    await expect(settle(calls, cloud)).resolves.toMatchObject({ results: { length: 40 } });
    expect(most).toBe(6);
  });

  it("tells the model why a look-up failed, and stops for a sign-in that has ended", async () => {
    const call = readCall(asks("overview"), TOOLS);
    const slow = cloudStandIn({ call: vi.fn().mockRejectedValue(new AiError("The Dan cloud did not answer in time.", 504)) });
    await expect(settle([call], slow)).resolves.toMatchObject({ results: [{ text: "The Dan cloud did not answer in time.", isError: true }] });
    const ended = cloudStandIn({ call: vi.fn().mockRejectedValue(new AiError("Sign in again.", 401, "unauthorized")) });
    await expect(settle([call], ended)).rejects.toMatchObject({ status: 401 });
  });

  it("is cut when it is too long, and says so", () => {
    const { text } = resultOf({ id: "c1", name: "overview" }, { text: "x".repeat(ANSWER_MAX + 1), isError: false });
    expect(text.startsWith("x".repeat(ANSWER_MAX))).toBe(true);
    expect(text.slice(ANSWER_MAX)).toBe("\n[Cut here: the answer was too long. Ask for less at a time.]");
  });
});

it("names a set of rules and tools, and any other set otherwise", () => {
  const given = toolsForModel(TOOLS);
  const set = setOf("rules", given);
  expect(setOf("rules", toolsForModel(TOOLS))).toBe(set);
  expect(setOf("other rules", given)).not.toBe(set);
  expect(setOf("rules", given.slice(1))).not.toBe(set);
});
