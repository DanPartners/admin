import { describe, expect, it, vi } from "vitest";
import type { ProviderKey } from "../api";
import { createAssistant, keyInUse, listOf, modelInUse, offeredNow, subjectNow } from "./assistant";
import type { ChatReply, ChatRequest, ModelChoice } from "./chat";
import { aKey, asksFor, says } from "./stand-ins";
import type { NamedSubject } from "./subject";

const LOTUS: NamedSubject = { kind: "shop", id: "s1", name: "Lotus House" };
const ELM: NamedSubject = { kind: "shop", id: "s2", name: "Elm & Co" };
const CHECK = { label: "Check this shop", text: "Check the shop with id s1." };

function setUp({ keys = [aKey()], reply = says("Fine.") } = {}) {
  const has: { keys: ProviderKey[] | undefined } = { keys };
  const ask = vi.fn<(request: ChatRequest, signal: AbortSignal) => Promise<ChatReply>>(async () => reply);
  const models = vi.fn<(keyId: string) => Promise<ModelChoice[]>>(async () => [{ id: "model-a", label: "Model A" }]);
  const readKeys = vi.fn(async () => {});
  const assistant = createAssistant({
    keys: () => has.keys,
    readKeys,
    models,
    ask,
    sayYes: async ({ call: { id, name } }) => ({ result: { id, name, text: "Done.", isError: false } }),
    today: () => "2026-12-24",
  });
  return { assistant, ask, models, readKeys, has };
}

describe("the key and the model in use", () => {
  const ours = aKey();
  const theirs = aKey({ id: "k2", isDefault: false, defaultModel: null });

  it("starts with the default key and the model that it starts with", () => {
    expect(keyInUse({ pickedKey: null }, [theirs, ours])).toBe(ours);
    expect(modelInUse({ pickedKey: null, pickedModels: {} }, [theirs, ours])).toBe("model-a");
  });

  it("goes by what was picked, for each key apart", () => {
    const state = { pickedKey: "k2", pickedModels: { k1: "model-b" } };
    expect(keyInUse(state, [ours, theirs])).toBe(theirs);
    expect(modelInUse(state, [ours, theirs])).toBe("");
    expect(modelInUse({ ...state, pickedKey: "k1" }, [ours, theirs])).toBe("model-b");
  });

  it("goes back to the default when the picked key was deleted", () => {
    expect(keyInUse({ pickedKey: "gone" }, [ours])).toBe(ours);
    expect(keyInUse({ pickedKey: "gone" }, [])).toBeNull();
    expect(keyInUse({ pickedKey: null }, undefined)).toBeNull();
  });
});

describe("what a question goes along with", () => {
  it("is what the page has open, by its kind and id only", async () => {
    const { assistant, ask } = setUp();
    assistant.look(LOTUS);
    await assistant.ask("Is it open?");
    expect(ask.mock.calls[0][0].messages[0]).toEqual({ role: "user", text: "Is it open?", day: "2026-12-24", about: { kind: "shop", id: "s1" } });
    expect(JSON.stringify(ask.mock.calls[0][0])).not.toContain("Lotus");
  });

  it("is nothing once Dan takes it away, until something else is open", () => {
    const { assistant } = setUp();
    assistant.look(LOTUS);
    assistant.drop();
    expect(subjectNow(assistant.read())).toBeNull();
    assistant.look({ ...LOTUS });
    expect(subjectNow(assistant.read())).toBeNull();
    assistant.look(ELM);
    expect(subjectNow(assistant.read())).toEqual(ELM);
  });

  it("goes with the page, but not when the next page has said what it has open", () => {
    const { assistant } = setUp();
    const leaveLotus = assistant.look(LOTUS);
    const leaveElm = assistant.look(ELM);
    leaveLotus();
    expect(assistant.read().about).toEqual(ELM);
    leaveElm();
    expect(assistant.read().about).toBeNull();
  });
});

describe("asking", () => {
  it("empties the field, and leaves it alone when nothing can be asked", async () => {
    const { assistant, ask, has } = setUp();
    assistant.type("  Hello  ");
    has.keys = [];
    await assistant.ask("  Hello  ");
    expect(ask).not.toHaveBeenCalled();
    expect(assistant.read().draft).toBe("  Hello  ");
    has.keys = [aKey()];
    await assistant.ask("  Hello  ");
    expect(ask.mock.calls[0][0].messages[0]).toMatchObject({ text: "Hello" });
    expect(assistant.read().draft).toBe("");
  });

  it("asks nothing without a model", async () => {
    const { assistant, ask } = setUp({ keys: [aKey({ defaultModel: null })] });
    await assistant.ask("Hello");
    expect(ask).not.toHaveBeenCalled();
    assistant.pickModel("model-b");
    await assistant.ask("Hello");
    expect(ask.mock.calls[0][0]).toMatchObject({ keyId: "k1", model: "model-b" });
  });
});

describe("a ready question from a page", () => {
  it("opens the drawer on a new chat that begins with it", async () => {
    const { assistant, ask } = setUp();
    await assistant.ask("Something else");
    assistant.look(LOTUS);
    await assistant.begin(CHECK);
    expect(assistant.read()).toMatchObject({ isOpen: true, offered: null });
    expect(ask.mock.calls[1][0].messages).toEqual([{ role: "user", ...CHECK, day: "2026-12-24", about: { kind: "shop", id: "s1" } }]);
  });

  it("is offered, and not sent, while there is no key", async () => {
    const { assistant, ask, has, readKeys } = setUp();
    has.keys = undefined;
    assistant.look(LOTUS);
    await assistant.begin(CHECK);
    expect(readKeys).toHaveBeenCalled();
    expect(ask).not.toHaveBeenCalled();
    expect(offeredNow(assistant.read(), false)).toBe(CHECK);
    has.keys = [aKey()];
    await assistant.askReady(CHECK);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(assistant.read().offered).toBeNull();
  });

  it("waits for the keys to be read", async () => {
    const { assistant, ask, has, readKeys } = setUp();
    has.keys = undefined;
    readKeys.mockImplementationOnce(async () => {
      has.keys = [aKey()];
    });
    await assistant.begin(CHECK);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("puts back what Dan had taken away, as it is asked about", async () => {
    const { assistant, ask } = setUp();
    assistant.look(LOTUS);
    assistant.drop();
    await assistant.begin(CHECK);
    expect(ask.mock.calls[0][0].messages[0]).toMatchObject({ about: { kind: "shop", id: "s1" } });
  });

  it("is offered beside what it is about, and on the page of the chat", () => {
    const offered = { question: CHECK, about: LOTUS };
    expect(offeredNow({ offered, about: LOTUS }, false)).toBe(CHECK);
    expect(offeredNow({ offered, about: ELM }, false)).toBeNull();
    expect(offeredNow({ offered, about: null }, true)).toBe(CHECK);
    expect(offeredNow({ offered: null, about: null }, true)).toBeNull();
  });

  it("does not take a change away that is on its way", async () => {
    let done: () => void = () => {};
    const { ask, ...rest } = setUp({ reply: asksFor("w1") });
    const assistant = createAssistant({
      keys: () => [aKey()],
      readKeys: rest.readKeys,
      models: rest.models,
      ask,
      sayYes: ({ call: { id, name } }) => new Promise((resolve) => (done = () => resolve({ result: { id, name, text: "Done.", isError: false } }))),
      today: () => "2026-12-24",
    });
    await assistant.ask("Suspend it");
    const confirming = assistant.chat.confirm("w1");
    assistant.look(LOTUS);
    await assistant.begin(CHECK);
    assistant.newChat();
    expect(assistant.chat.read()).toMatchObject({ changing: "w1", waiting: [{ call: { id: "w1" } }] });
    expect(offeredNow(assistant.read(), false)).toBe(CHECK);
    ask.mockResolvedValue(says("Done."));
    done();
    await confirming;
  });
});

describe("the list of models", () => {
  it("is read once for a key, and again after a failure or when the key was replaced", async () => {
    const { assistant, models } = setUp();
    const key = aKey();
    await assistant.readModels(key);
    await assistant.readModels(key);
    expect(models).toHaveBeenCalledTimes(1);
    expect(assistant.read().models[listOf(key)]).toEqual({ state: "ready", choices: [{ id: "model-a", label: "Model A" }] });

    const replaced = aKey({ replacedAt: "2026-12-25T10:00:00.000Z" });
    models.mockRejectedValueOnce(new Error("The provider does not take this key."));
    await assistant.readModels(replaced);
    expect(assistant.read().models[listOf(replaced)]).toMatchObject({ state: "failed" });
    await assistant.readModels(replaced);
    expect(assistant.read().models[listOf(replaced)]).toMatchObject({ state: "ready" });
    expect(models).toHaveBeenCalledTimes(3);
  });
});

it("keeps what is typed and the chat while the drawer is closed", async () => {
  const { assistant } = setUp();
  assistant.open();
  await assistant.ask("Hello");
  assistant.type("half a sen");
  assistant.close();
  assistant.open();
  expect(assistant.read()).toMatchObject({ isOpen: true, draft: "half a sen" });
  expect(assistant.chat.read().messages).toHaveLength(2);
});
