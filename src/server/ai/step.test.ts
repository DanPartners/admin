import { describe, expect, it, vi } from "vitest";
import type { Cloud } from "./cloud";
import type { Adapter, Answer } from "./providers/types";
import { asks, CARD, cloudStandIn, fromDan, PROVIDER_KEY, TOOLS, whole } from "./stand-ins";
import { step } from "./step";

function one(answer: Answer, cloud: Cloud = cloudStandIn()) {
  const ask = vi.fn<Adapter["ask"]>(async () => answer);
  const chat = { keyId: "key-1", model: "model-1", messages: [fromDan("Is Lotus House open?")] };
  const run = step({ chat, cloud, adapterFor: () => ({ ask, models: vi.fn() }), signal: new AbortController().signal });
  return { ask, run };
}

describe("one step of a chat", () => {
  it("asks the model once, with the cloud's rules and tools and without a confirm", async () => {
    const { ask, run } = one(whole({ text: "Yes, it is open." }));
    await expect(run).resolves.toEqual({
      message: { role: "assistant", made: { keyId: "key-1", provider: "ANTHROPIC", model: "model-1", set: expect.stringMatching(/^[0-9a-f]{16}$/) }, raw: [{ type: "text" }], text: "Yes, it is open.", calls: [] },
      results: [],
      waiting: [],
      stop: "done",
    });
    expect(ask).toHaveBeenCalledTimes(1);
    const [asked] = ask.mock.calls[0];
    expect(asked).toMatchObject({ keyId: "key-1", secret: PROVIDER_KEY, model: "model-1", rules: expect.stringContaining("The cloud's own rules.") });
    expect(asked.tools.map(({ name }) => name)).toEqual(TOOLS.map(({ name }) => name));
    expect(JSON.stringify(asked.tools)).not.toContain("confirm");
  });

  it("looks up what was asked for, and only shows a change", async () => {
    const cloud = cloudStandIn();
    const calls = [asks("get_shop", { shop: "lotus-house" }), asks("suspend_shop", { shop: "lotus-house", confirm: "true" }), asks("overview")];
    const { message, results, waiting, stop } = await one(whole({ calls }), cloud).run;
    expect(stop).toBe("tools");
    expect(results.map(({ name }) => name)).toEqual(["get_shop", "overview"]);
    expect(waiting).toEqual([{ call: { id: "call-suspend_shop", name: "suspend_shop", args: { shop: "lotus-house" }, title: "Suspend a shop", changes: true }, card: CARD }]);
    expect(message.calls.map(({ changes }) => changes)).toEqual([false, true, false]);
    expect(cloud.call).toHaveBeenCalledTimes(3);
    for (const [, args] of vi.mocked<Cloud["call"]>(cloud.call).mock.calls) expect(args).not.toHaveProperty("confirm");
  });

  it.each(["cut-off", "refused"] as const)("keeps the words of an answer that is %s, and runs nothing", async (end) => {
    const cloud = cloudStandIn();
    const { message, results, waiting, stop } = await one({ raw: null, text: "I look", calls: [], end }, cloud).run;
    expect({ stop, text: message.text, raw: message.raw, results, waiting }).toEqual({ stop: end, text: "I look", raw: null, results: [], waiting: [] });
    expect(cloud.call).not.toHaveBeenCalled();
  });

  it("knows an answer without a word, which does not go back to the provider", async () => {
    await expect(one(whole({ text: " " })).run).resolves.toMatchObject({ stop: "empty", message: { raw: null, calls: [] } });
  });

  it("never gives the browser the key", async () => {
    const reply = await one(whole({ text: "Hello", calls: [asks("overview")] })).run;
    expect(JSON.stringify(reply)).not.toContain(PROVIDER_KEY);
  });
});
