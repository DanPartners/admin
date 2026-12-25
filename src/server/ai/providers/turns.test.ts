import { describe, expect, it } from "vitest";
import type { ChatMessage } from "@/lib/ai/chat";
import { fromDan, fromModel, lookedUp } from "../stand-ins";
import { isOwn, turnsOf } from "./turns";

const RAW = [{ type: "thinking", signature: "signed" }];
const made = (change = {}) => ({ keyId: "key-1", provider: "ANTHROPIC" as const, model: "model-1", set: "set-1", ...change });
const now = { keyId: "key-1", set: "set-1" };

describe("a provider's own message", () => {
  it("goes back word for word to the same key, with the same rules and tools", () => {
    expect(isOwn(fromModel({ raw: RAW }), now)).toBe(true);
    // Another model of the same account reads what it can, and passes over the rest.
    expect(isOwn(fromModel({ raw: RAW, made: made({ model: "model-2" }) }), now)).toBe(true);
    expect(isOwn(fromModel({ raw: RAW, made: made({ keyId: "key-2" }) }), now)).toBe(false);
    expect(isOwn(fromModel({ raw: RAW, made: made({ set: "set-2" }) }), now)).toBe(false);
    expect(isOwn(fromModel({ raw: null }), now)).toBe(false);
  });
});

describe("a chat in turns", () => {
  const chat: ChatMessage[] = [
    fromDan("First"),
    ...lookedUp("toolu:odd/id", { raw: RAW }),
    fromModel({ raw: RAW, text: "It is open." }),
    fromDan("Second"),
    ...lookedUp("toolu:odd/id", { raw: RAW }),
  ];

  it("keeps its own messages and their ids", () => {
    const turns = turnsOf(chat, () => true);
    expect(turns.map(({ role }) => role)).toEqual(["user", "own", "found", "own", "user", "own", "found"]);
    expect(turns[1]).toEqual({ role: "own", raw: RAW });
    expect(turns[2]).toMatchObject({ results: [{ id: "toolu:odd/id" }] });
  });

  it("tells another's in words and calls, each with an id of its own", () => {
    const turns = turnsOf(chat, () => false);
    expect(turns.map(({ role }) => role)).toEqual(["user", "said", "found", "said", "user", "said", "found"]);
    expect(turns[1]).toMatchObject({ text: "I look it up.", calls: [{ id: "call_1_0", name: "get_shop", args: { shop: "lotus-house" } }], isNow: false });
    expect(turns[2]).toMatchObject({ results: [{ id: "call_1_0", text: "It is open." }] });
    // The same id came back a second time, and is another one here.
    expect(turns[5]).toMatchObject({ calls: [{ id: "call_5_0" }], isNow: true });
    expect(turns[6]).toMatchObject({ results: [{ id: "call_5_0" }] });
    expect(JSON.stringify(turns)).not.toContain("signed");
  });

  it("leaves out a message that has nothing in it", () => {
    const turns = turnsOf([fromDan("First"), fromModel(), fromDan("Second")], () => false);
    expect(turns.map(({ role }) => role)).toEqual(["user", "user"]);
  });

  it("gives each question its day and what was open, the same each time", () => {
    const [turn] = turnsOf([fromDan("Hello", { about: { kind: "shop", id: "shop_1" } })], () => true);
    expect(turn).toEqual({ role: "user", text: "Hello\n\n(Today is Thursday 24 December 2026. Open beside this chat: the shop with id shop_1.)" });
  });
});
