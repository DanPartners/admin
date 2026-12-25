import { afterEach, describe, expect, it, vi } from "vitest";
import type { AssistantMessage, ChatMessage } from "@/lib/ai/chat";
import { PROVIDERS, type KeyProvider } from "@/lib/ai/providers";
import { fromDan, fromModel, lookedUp, network, PROVIDER_KEY, TOOLS } from "../stand-ins";
import { toolsForModel } from "../tools";
import { ADAPTERS } from "./index";
import type { Ask } from "./types";

/*
 * The three forms, against answers written as the providers' own pages show
 * them. No test here reaches a provider.
 */

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const signal = () => new AbortController().signal;
const ask = (change: Partial<Ask> = {}): Ask => ({
  keyId: "key-1",
  secret: PROVIDER_KEY,
  model: "model-1",
  rules: "The rules.",
  tools: toolsForModel(TOOLS),
  set: "set-1",
  messages: [fromDan("Is Lotus House open?")],
  signal: signal(),
  ...change,
});

const SAID = "Is Lotus House open?\n\n(Today is Thursday 24 December 2026.)";

/** The least that each provider answers with. */
const PLAIN: Record<KeyProvider, unknown> = {
  ANTHROPIC: { type: "message", role: "assistant", content: [{ type: "text", text: "Yes." }], stop_reason: "end_turn" },
  OPENAI: { object: "response", status: "completed", output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text: "Yes.", annotations: [] }] }] },
  XAI: { object: "response", status: "completed", output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text: "Yes.", annotations: [] }] }] },
  GOOGLE: { object: "chat.completion", choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: "Yes." } }] },
  OPENROUTER: { object: "chat.completion", choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: "Yes." } }] },
};

const ADDRESS: Record<KeyProvider, { ask: string; models: string }> = {
  ANTHROPIC: { ask: "https://api.anthropic.com/v1/messages", models: "https://api.anthropic.com/v1/models?limit=100" },
  OPENAI: { ask: "https://api.openai.com/v1/responses", models: "https://api.openai.com/v1/models" },
  XAI: { ask: "https://api.grok.com/v1/responses", models: "https://api.grok.com/v1/models" },
  GOOGLE: { ask: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", models: "https://generativelanguage.googleapis.com/v1beta/openai/models" },
  OPENROUTER: { ask: "https://openrouter.ai/api/v1/chat/completions", models: "https://openrouter.ai/api/v1/models/user" },
};

describe.each(PROVIDERS)("%s", (provider) => {
  it("is asked at its own address with Dan's key, whatever the server's settings say", async () => {
    for (const name of ["ANTHROPIC_BASE_URL", "OPENAI_BASE_URL"]) vi.stubEnv(name, "https://elsewhere.example");
    for (const name of ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "OPENAI_API_KEY", "OPENAI_ADMIN_KEY", "OPENAI_ORG_ID", "OPENAI_PROJECT_ID"]) vi.stubEnv(name, "not-this-one");
    const sent = network(({ url }) => ({ body: url === ADDRESS[provider].ask ? PLAIN[provider] : { data: [] } }));
    await expect(ADAPTERS[provider].ask(ask())).resolves.toMatchObject({ end: "whole", text: "Yes.", calls: [] });
    await ADAPTERS[provider].models(PROVIDER_KEY, signal());
    expect(sent.map(({ url }) => url)).toEqual([ADDRESS[provider].ask, ADDRESS[provider].models]);
    for (const { headers } of sent) {
      const all = JSON.stringify([...headers]);
      expect(all).toContain(PROVIDER_KEY);
      expect(all).not.toContain("not-this-one");
    }
  });

  it("gets every tool, the rules and the question, and never a confirm", async () => {
    const sent = network(() => ({ body: PLAIN[provider] }));
    await ADAPTERS[provider].ask(ask());
    const body = JSON.stringify(sent[0].body);
    for (const { name } of TOOLS) expect(body).toContain(`"${name}"`);
    expect(body).toContain("The rules.");
    expect(body).toContain(JSON.stringify(SAID));
    expect(body).not.toContain("confirm");
    // The key is in a header, and in nothing that a provider may keep with the chat.
    expect(body).not.toContain(PROVIDER_KEY);
    expect(sent[0].body.model).toBe("model-1");
  });

  it("reads a chat that another provider began", async () => {
    const sent = network(() => ({ body: PLAIN[provider] }));
    const other: AssistantMessage["made"] = { keyId: "key-2", provider: provider === "XAI" ? "GOOGLE" : "XAI", model: "model-2", set: "set-1" };
    const [asked, found] = lookedUp("functions.get_shop:0", { made: other, raw: { secret_thoughts: "sealed for another" } });
    const done = fromModel({ made: other, raw: { secret_thoughts: "sealed for another" }, text: "It is open." });
    await ADAPTERS[provider].ask(ask({ messages: [fromDan("Is Lotus House open?"), asked, found, done, fromDan("And now?")] }));
    const body = JSON.stringify(sent[0].body);
    expect(body).not.toContain("sealed for another");
    expect(body).not.toContain("functions.get_shop:0");
    // The call and what came of it still belong together.
    expect(body.match(/call_1_0/g)).toHaveLength(2);
    for (const words of ["I look it up.", "It is open.", "And now?"]) expect(body).toContain(words);
  });
});

/** Its own answer with a call in it, and then the same chat one step on. */
async function twice(provider: KeyProvider, first: unknown) {
  const sent = network(() => ({ body: first }));
  const answer = await ADAPTERS[provider].ask(ask());
  const message = fromModel({ made: { keyId: "key-1", provider, model: "model-1", set: "set-1" }, raw: JSON.parse(JSON.stringify(answer.raw)), text: answer.text, calls: answer.calls.map((call) => ({ ...call, title: "", changes: false })) });
  const results: ChatMessage = { role: "tools", results: answer.calls.map(({ id, name }, at) => ({ id, name, text: `found ${at}`, isError: at === 1 })) };
  await ADAPTERS[provider].ask(ask({ messages: [fromDan("Is Lotus House open?"), message, results] }));
  return { answer, body: sent[1].body };
}

describe("Claude's Messages API", () => {
  const content = [
    { type: "thinking", thinking: "", signature: "signed" },
    { type: "text", text: "I look it up." },
    { type: "tool_use", id: "toolu_1", name: "get_shop", input: { shop: "lotus-house" } },
    { type: "tool_use", id: "toolu_2", name: "overview", input: {} },
  ];

  it("gets its own message back word for word, with what came of the calls", async () => {
    const { answer, body } = await twice("ANTHROPIC", { type: "message", role: "assistant", content, stop_reason: "tool_use" });
    expect(answer).toEqual({
      end: "whole",
      raw: content,
      text: "I look it up.",
      calls: [
        { id: "toolu_1", name: "get_shop", args: { shop: "lotus-house" } },
        { id: "toolu_2", name: "overview", args: {} },
      ],
    });
    expect(body.messages).toEqual([
      { role: "user", content: SAID },
      { role: "assistant", content },
      {
        role: "user",
        content: [
          { type: "tool_result", tool_use_id: "toolu_1", content: "found 0" },
          { type: "tool_result", tool_use_id: "toolu_2", content: "found 1", is_error: true },
        ],
      },
    ]);
  });

  it("sets nothing that a newer model refuses", async () => {
    const sent = network(() => ({ body: PLAIN.ANTHROPIC }));
    await ADAPTERS.ANTHROPIC.ask(ask());
    expect(Object.keys(sent[0].body).sort()).toEqual(["cache_control", "max_tokens", "messages", "model", "system", "tools"]);
  });

  it.each([
    ["max_tokens", "cut-off"],
    ["model_context_window_exceeded", "cut-off"],
    ["pause_turn", "cut-off"],
    ["something_new", "cut-off"],
    [null, "cut-off"],
    ["refusal", "refused"],
  ])("runs no tool of an answer that ended with %s", async (reason, end) => {
    network(() => ({ body: { type: "message", role: "assistant", content, stop_reason: reason } }));
    await expect(ADAPTERS.ANTHROPIC.ask(ask())).resolves.toEqual({ end, raw: null, text: "I look it up.", calls: [] });
  });

  it("lists the models that are still there by their names", async () => {
    network(() => ({
      body: {
        data: [
          { id: "claude-new", display_name: "Claude New", lifecycle: "active" },
          { id: "claude-old", display_name: "Claude Old", lifecycle: "deprecated" },
          { id: "claude-gone", display_name: "Claude Gone", lifecycle: "retired" },
          { id: "claude-bare", display_name: "" },
        ],
      },
    }));
    await expect(ADAPTERS.ANTHROPIC.models(PROVIDER_KEY, signal())).resolves.toEqual([
      { id: "claude-new", label: "Claude New" },
      { id: "claude-old", label: "Claude Old" },
      { id: "claude-bare", label: "claude-bare" },
    ]);
  });
});

describe.each(["OPENAI", "XAI"] as const)("the Responses API at %s", (provider) => {
  const output = [
    { type: "reasoning", id: "rs_1", summary: [], encrypted_content: "sealed" },
    { type: "message", id: "msg_1", role: "assistant", status: "completed", phase: "commentary", content: [{ type: "output_text", text: "I look it up.", annotations: [] }] },
    { type: "function_call", id: "fc_1", call_id: "call_a", name: "get_shop", arguments: '{"shop":"lotus-house"}', status: "completed" },
    { type: "function_call", id: "fc_2", call_id: "call_b", name: "overview", arguments: "", status: "completed" },
  ];

  it("gets its own items back word for word, with what came of the calls", async () => {
    const { answer, body } = await twice(provider, { object: "response", status: "completed", output });
    expect(answer).toMatchObject({
      end: "whole",
      text: "I look it up.",
      calls: [
        { id: "call_a", name: "get_shop", args: { shop: "lotus-house" } },
        { id: "call_b", name: "overview", args: {} },
      ],
    });
    expect(body.input).toEqual([
      { role: "user", content: SAID },
      ...output,
      { type: "function_call_output", call_id: "call_a", output: "found 0" },
      { type: "function_call_output", call_id: "call_b", output: "Error: found 1" },
    ]);
  });

  it("asks the provider to keep nothing", async () => {
    const sent = network(() => ({ body: PLAIN[provider] }));
    await ADAPTERS[provider].ask(ask());
    expect(sent[0].body.store).toBe(false);
    expect(sent[0].body.instructions).toBe("The rules.");
    expect(sent[0].body.include).toEqual(provider === "XAI" ? ["reasoning.encrypted_content"] : undefined);
  });

  it("runs no tool of an answer that is not whole, and says when it was refused", async () => {
    const answer = async (body: object) => {
      network(() => ({ body: { object: "response", output, ...body } }));
      return ADAPTERS[provider].ask(ask());
    };
    await expect(answer({ status: "incomplete", incomplete_details: { reason: "max_output_tokens" } })).resolves.toEqual({ end: "cut-off", raw: null, text: "I look it up.", calls: [] });
    await expect(answer({ status: "in_progress" })).resolves.toMatchObject({ end: "cut-off", calls: [] });
    await expect(answer({ status: "incomplete", incomplete_details: { reason: "content_filter" } })).resolves.toMatchObject({ end: "refused", calls: [] });
    const refusal = [{ type: "message", role: "assistant", content: [{ type: "refusal", refusal: "I cannot help with that." }] }];
    await expect(answer({ status: "completed", output: refusal })).resolves.toEqual({ end: "refused", raw: null, text: "I cannot help with that.", calls: [] });
    await expect(answer({ status: "failed", error: { message: "The model broke." } })).rejects.toMatchObject({ name: "ProviderFault", message: "The model broke." });
  });

  it("says so when the arguments of a call cannot be read", async () => {
    const broken = ['{"shop":', '["lotus-house"]', "null"].map((text, at) => ({ type: "function_call", call_id: `c${at}`, name: "get_shop", arguments: text }));
    network(() => ({ body: { object: "response", status: "completed", output: broken } }));
    const { calls } = await ADAPTERS[provider].ask(ask());
    expect(calls).toHaveLength(3);
    for (const call of calls) expect(call).toMatchObject({ args: {}, problem: expect.stringContaining("could not be read") });
  });

  it("lists the newest model first, and none that cannot chat", async () => {
    const data = [
      { id: "older", created: 1 },
      { id: "newer", created: 2 },
      { id: "text-embedding-9", created: 9 },
      { id: "some-image-model", created: 9 },
      { id: "some-tts", created: 9 },
    ];
    network(() => ({ body: { data } }));
    await expect(ADAPTERS[provider].models(PROVIDER_KEY, signal())).resolves.toEqual([
      { id: "newer", label: "newer" },
      { id: "older", label: "older" },
    ]);
  });
});

describe.each(["GOOGLE", "OPENROUTER"] as const)("Chat Completions at %s", (provider) => {
  const calls = [
    { id: "function-call-1", type: "function", function: { name: "get_shop", arguments: '{"shop":"lotus-house"}' }, extra_content: { google: { thought_signature: "signed" } } },
    { id: "function-call-2", type: "function", function: { name: "overview", arguments: "{}" } },
  ];
  const message = { role: "assistant", content: "I look it up.", tool_calls: calls, reasoning_details: [{ type: "reasoning.encrypted", data: "sealed" }] };
  const choice = (change: object) => ({ object: "chat.completion", choices: [{ index: 0, finish_reason: "tool_calls", message, ...change }] });

  it("gets its own message back word for word, with what came of the calls", async () => {
    const { answer, body } = await twice(provider, choice({}));
    expect(answer).toMatchObject({ end: "whole", text: "I look it up.", calls: [{ id: "function-call-1", args: { shop: "lotus-house" } }, { id: "function-call-2" }] });
    expect(body.messages).toEqual([
      { role: "system", content: "The rules." },
      { role: "user", content: SAID },
      message,
      { role: "tool", tool_call_id: "function-call-1", content: "found 0" },
      { role: "tool", tool_call_id: "function-call-2", content: "Error: found 1" },
    ]);
  });

  it("describes the tools in the words that every model takes", async () => {
    const sent = network(() => ({ body: PLAIN[provider] }));
    await ADAPTERS[provider].ask(ask());
    expect(sent[0].body.tools).toEqual([
      { type: "function", function: { name: "get_shop", description: "One shop.", parameters: { type: "object", properties: { shop: { type: "string", maxLength: 64 } }, required: ["shop"] } } },
      { type: "function", function: { name: "overview", description: "Everything at a glance." } },
      { type: "function", function: { name: "suspend_shop", description: "Stops a shop.", parameters: { type: "object", properties: { shop: { type: "string" } }, required: ["shop"] } } },
    ]);
  });

  it("keeps an argument that is called like a word of the schema", async () => {
    const sent = network(() => ({ body: PLAIN[provider] }));
    const inputSchema = { type: "object", properties: { items: { type: "array", uniqueItems: true, items: { type: "object", additionalProperties: false, properties: { properties: { type: "string" } } } } }, required: ["items"] };
    await ADAPTERS[provider].ask(ask({ tools: [{ name: "odd", description: "", inputSchema }] }));
    const [{ function: made }] = sent[0].body.tools as [{ function: { parameters: unknown } }];
    expect(made.parameters).toEqual({ type: "object", properties: { items: { type: "array", items: { type: "object", properties: { properties: { type: "string" } } } } }, required: ["items"] });
  });

  it("runs no tool of an answer that is not whole, and says when it was refused", async () => {
    const answer = async (body: object) => {
      network(() => ({ body }));
      return ADAPTERS[provider].ask(ask());
    };
    await expect(answer(choice({ finish_reason: "length" }))).resolves.toEqual({ end: "cut-off", raw: null, text: "I look it up.", calls: [] });
    await expect(answer(choice({ finish_reason: "something_new" }))).resolves.toMatchObject({ end: "cut-off", calls: [] });
    await expect(answer(choice({ finish_reason: "content_filter" }))).resolves.toMatchObject({ end: "refused", calls: [] });
    await expect(answer(choice({ finish_reason: "stop", message: { role: "assistant", content: null, refusal: "I cannot." } }))).resolves.toMatchObject({ end: "refused", text: "I cannot." });
    // A fault can sit inside a 200.
    await expect(answer({ error: { message: "The model is gone." } })).rejects.toMatchObject({ name: "ProviderFault", message: "The model is gone." });
    await expect(answer(choice({ finish_reason: "error", error: { message: "It broke half way." } }))).rejects.toMatchObject({ name: "ProviderFault", message: "It broke half way." });
    await expect(answer({ choices: [] })).rejects.toMatchObject({ name: "ProviderFault" });
  });

  it("gives a call an id when the model gave none, and keeps it", async () => {
    const bare = [0, 1].map(() => ({ id: "", type: "function", function: { name: "overview", arguments: "{}" } }));
    const { answer, body } = await twice(provider, choice({ message: { role: "assistant", content: null, tool_calls: bare } }));
    const ids = answer.calls.map(({ id }) => id);
    expect(new Set(ids).size).toBe(2);
    expect(ids.every(Boolean)).toBe(true);
    const [, , own, ...found] = body.messages as { tool_calls: { id: string }[]; tool_call_id: string }[];
    expect(own.tool_calls.map(({ id }) => id)).toEqual(ids);
    expect(found.map(({ tool_call_id: id }) => id)).toEqual(ids);
  });
});

describe("Google", () => {
  const SKIPPED = { google: { thought_signature: "skip_thought_signature_validator" } };
  type Sent = { role: string; tool_calls?: { extra_content?: unknown }[] }[];

  it("gets a mark on the first call of each step of the answer that is still being made, when another model made it", async () => {
    const sent = network(() => ({ body: PLAIN.GOOGLE }));
    const before = lookedUp("a", { made: { keyId: "key-2", provider: "OPENAI", model: "m", set: "set-1" }, raw: [] });
    await ADAPTERS.GOOGLE.ask(ask({ messages: [fromDan("First"), ...before, fromDan("Second"), ...before, ...before] }));
    const calls = (sent[0].body.messages as Sent).flatMap(({ tool_calls: made }) => made ?? []);
    // Google does not look at the steps before the last question.
    expect(calls.map(({ extra_content: mark }) => mark)).toEqual([undefined, SKIPPED, SKIPPED]);
  });

  it("does not get one model's signature for another", async () => {
    const sent = network(() => ({ body: PLAIN.GOOGLE }));
    const raw = { role: "assistant", content: null, tool_calls: [{ id: "a", type: "function", function: { name: "get_shop", arguments: "{}" }, extra_content: { google: { thought_signature: "signed by model-1" } } }] };
    const messages = [fromDan("First"), ...lookedUp("a", { made: { keyId: "key-1", provider: "GOOGLE", model: "model-1", set: "set-1" }, raw })];
    await ADAPTERS.GOOGLE.ask(ask({ messages }));
    expect(JSON.stringify(sent[0].body)).toContain("signed by model-1");
    await ADAPTERS.GOOGLE.ask(ask({ messages, model: "model-2" }));
    expect(JSON.stringify(sent[1].body)).not.toContain("signed by model-1");
    expect(JSON.stringify(sent[1].body)).toContain("skip_thought_signature_validator");
  });

  it("lists its chat models without the word in front", async () => {
    network(() => ({ body: { data: [{ id: "models/gemini-new" }, { id: "models/gemini-embedding-1" }, { id: "models/other-new" }] } }));
    await expect(ADAPTERS.GOOGLE.models(PROVIDER_KEY, signal())).resolves.toEqual([{ id: "gemini-new", label: "gemini-new" }]);
  });
});

it("marks no call for OpenRouter, and lists the models of its key that can use tools by their names", async () => {
  const supported_parameters = ["temperature", "tools"];
  const data = [{ id: "a/b", name: "A: B", supported_parameters }, { id: "c/d", supported_parameters }, { id: "e/f", supported_parameters: ["temperature"] }];
  const sent = network(({ url }) => ({ body: url.includes("/models") ? { data } : PLAIN.OPENROUTER }));
  await ADAPTERS.OPENROUTER.ask(ask({ messages: [fromDan("First"), ...lookedUp("a", { made: { keyId: "key-2", provider: "OPENAI", model: "m", set: "set-1" }, raw: [] })] }));
  expect(JSON.stringify(sent[0].body)).not.toContain("extra_content");
  await expect(ADAPTERS.OPENROUTER.models(PROVIDER_KEY, signal())).resolves.toEqual([
    { id: "a/b", label: "A: B" },
    { id: "c/d", label: "c/d" },
  ]);
});
