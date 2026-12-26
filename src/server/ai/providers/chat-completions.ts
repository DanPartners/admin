import { randomUUID } from "node:crypto";
import type OpenAI from "openai";
import type { AssistantMessage } from "@/lib/ai/chat";
import type { ModelTool } from "../tools";
import { foundText, openaiClient } from "./responses";
import { isOwn, turnsOf, type Turn } from "./turns";
import { ANSWER_TOKENS, callFromText, halfWay, NO_CHAT, ProviderFault, type Adapter, type Ask } from "./types";

type Param = OpenAI.Chat.ChatCompletionMessageParam;
type Choice = OpenAI.Chat.ChatCompletion.Choice;
type Call = OpenAI.Chat.ChatCompletionMessageFunctionToolCall;

type Ways = {
  address: string;
  models: Adapter["models"];
  /** When its own message can go back word for word. */
  own?: (message: AssistantMessage, ask: Ask) => boolean;
  /** What the first call of a step from another model needs. */
  sign?: (call: Call) => Call;
};

/**
 * Chat Completions, the form that Google and OpenRouter share. The model's
 * message goes back as it came: Google signs each step's first call, and
 * OpenRouter keeps what a model thought in it.
 */
function chatCompletions({ address, models, own = isOwn, sign = (call) => call }: Ways): Adapter {
  return {
    models,
    async ask(ask) {
      const answer = await openaiClient(ask.secret, address).chat.completions.create(
        {
          model: ask.model,
          max_completion_tokens: ANSWER_TOKENS,
          messages: [{ role: "system", content: ask.rules }, ...turnsOf(ask.messages, (message) => own(message, ask)).flatMap((turn) => paramsOf(turn, sign))],
          tools: ask.tools.map(functionOf),
        },
        { signal: ask.signal },
      );
      const { message, finish_reason: reason } = firstOf(answer);
      const text = message.content ?? "";
      if (reason === "content_filter" || message.refusal) return halfWay("refused", text || (message.refusal ?? ""));
      // Some models behind these say `stop` and ask for a tool all the same.
      if (!["stop", "tool_calls", "function_call"].includes(reason)) return halfWay("cut-off", text);
      const asked = (message.tool_calls ?? []).map((call) => (call.id ? call : { ...call, id: `call_${randomUUID()}` }));
      const calls = asked.flatMap((call) => (call.type === "function" ? [callFromText(call.id, call.function.name, call.function.arguments)] : []));
      return { end: "whole", text, raw: asked.length > 0 ? { ...message, tool_calls: asked } : message, calls };
    },
  };
}

const GOOGLE = "https://generativelanguage.googleapis.com/v1beta/openai/";
const OPENROUTER = "https://openrouter.ai/api/v1";

/**
 * Google refuses a step of the running answer whose first call has no
 * signature. For calls that another model made, its own pages give this one
 * (ai.google.dev, Thought signatures).
 */
const NOT_SIGNED = { extra_content: { google: { thought_signature: "skip_thought_signature_validator" } } };

export const google = chatCompletions({
  address: GOOGLE,
  own: (message, ask) => isOwn(message, ask) && message.made.model === ask.model,
  sign: (call) => ({ ...call, ...NOT_SIGNED }),
  async models(secret, signal) {
    const page = await openaiClient(secret, GOOGLE).models.list({ signal });
    return page.data
      .map(({ id }) => id.replace(/^models\//, ""))
      .filter((id) => id.startsWith("gemini-") && !NO_CHAT.test(id))
      .map((id) => ({ id, label: id }));
  },
});

export const openrouter = chatCompletions({
  address: OPENROUTER,
  /** Its public list answers to any key, a wrong one too. This one is the key's own. */
  async models(secret, signal) {
    type Listed = { id: string; name?: string; supported_parameters?: string[] };
    const page = await openaiClient(secret, OPENROUTER).get<{ data: Listed[] }>("/models/user", { signal });
    return page.data.filter((model) => model.supported_parameters?.includes("tools")).map(({ id, name }) => ({ id, label: name || id }));
  },
});

/** OpenRouter can answer 200 with a fault in it, over the whole or in the one choice. */
function firstOf(answer: OpenAI.Chat.ChatCompletion): Choice {
  type Faulty = { error?: { message?: string } };
  const choice = answer.choices?.[0] as (Choice & Faulty) | undefined;
  const fault = choice?.error ?? (answer as Faulty).error;
  if (!choice?.message || fault || (choice.finish_reason as string) === "error") throw new ProviderFault(fault?.message ?? "The answer was empty.");
  return choice;
}

function paramsOf(turn: Turn, sign: (call: Call) => Call): Param[] {
  switch (turn.role) {
    case "user":
      return [{ role: "user", content: turn.text }];
    case "own":
      return [turn.raw as Param];
    case "said": {
      const calls = turn.calls.map(({ id, name, args }, index): Call => {
        const call: Call = { id, type: "function", function: { name, arguments: JSON.stringify(args) } };
        return turn.isNow && index === 0 ? sign(call) : call;
      });
      return [{ role: "assistant", content: turn.text || null, ...(calls.length > 0 ? { tool_calls: calls } : {}) }];
    }
    case "found":
      return turn.results.map((result) => ({ role: "tool", tool_call_id: result.id, content: foundText(result) }));
  }
}

function functionOf({ name, description, inputSchema }: ModelTool): OpenAI.Chat.ChatCompletionTool {
  const hasArguments = Object.keys((inputSchema.properties ?? {}) as object).length > 0;
  return { type: "function", function: { name, description, ...(hasArguments ? { parameters: plainSchema(inputSchema) } : {}) } };
}

/** Not every model takes these. Nothing gets looser without them: the cloud checks every argument itself. */
const NOT_EVERYWHERE = new Set(["additionalProperties", "uniqueItems", "exclusiveMinimum"]);

function plainSchema(schema: Record<string, unknown>): Record<string, unknown> {
  type Schema = Record<string, unknown>;
  const kept = Object.entries(schema).filter(([word]) => !NOT_EVERYWHERE.has(word));
  return Object.fromEntries(
    kept.map(([word, value]) => {
      if (word === "properties") return [word, Object.fromEntries(Object.entries(value as Record<string, Schema>).map(([name, inner]) => [name, plainSchema(inner)]))];
      if (word === "items") return [word, plainSchema(value as Schema)];
      return [word, value];
    }),
  );
}
