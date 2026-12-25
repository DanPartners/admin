import OpenAI from "openai";
import type { ToolResult } from "@/lib/ai/chat";
import { isOwn, turnsOf, type Turn } from "./turns";
import { ANSWER_TOKENS, callFromText, CLIENT, halfWay, NO_CHAT, ProviderFault, type Adapter } from "./types";

type Item = OpenAI.Responses.ResponseInputItem;
type Extra = Pick<OpenAI.Responses.ResponseCreateParamsNonStreaming, "include">;

/** Nothing about the client comes from the server's settings. */
export function openaiClient(secret: string, address: string): OpenAI {
  return new OpenAI({ ...CLIENT, apiKey: secret, baseURL: address, organization: null, project: null, adminAPIKey: null, webhookSecret: null, fetch: withoutList });
}

/** Google sends a fault as a list of one, in which the client finds no words. They are often the only ones that say what is wrong. */
async function withoutList(url: string | URL | Request, init?: RequestInit): Promise<Response> {
  const response = await fetch(url, init);
  if (response.ok) return response;
  const body: unknown = await response
    .clone()
    .json()
    .catch(() => null);
  return Array.isArray(body) ? new Response(JSON.stringify(body[0]), { status: response.status, headers: response.headers }) : response;
}

/** These forms have no field for a tool that failed. */
export const foundText = ({ text, isError }: ToolResult): string => (isError ? `Error: ${text}` : text);

/**
 * The Responses API, which OpenAI and xAI both have. `store: false`: the
 * provider is asked to keep nothing, so what its model thought comes back
 * sealed, and goes along again.
 */
function responses(address: string, extra: Extra = {}): Adapter {
  return {
    async ask(ask) {
      const answer = await openaiClient(ask.secret, address).responses.create(
        {
          ...extra,
          model: ask.model,
          store: false,
          max_output_tokens: ANSWER_TOKENS,
          instructions: ask.rules,
          input: turnsOf(ask.messages, (message) => isOwn(message, ask)).flatMap(itemsOf),
          // Strict would ask for every argument of every tool.
          tools: ask.tools.map(({ name, description, inputSchema }) => ({ type: "function" as const, name, description, parameters: inputSchema, strict: false })),
        },
        { signal: ask.signal },
      );
      if (answer.status === "failed" || answer.status === "cancelled") throw new ProviderFault(answer.error?.message ?? "The answer failed.");
      const parts = answer.output.flatMap((item) => (item.type === "message" ? item.content : []));
      const text = parts
        .map((part) => (part.type === "refusal" ? part.refusal : part.text))
        .filter(Boolean)
        .join("\n\n");
      if (answer.incomplete_details?.reason === "content_filter" || parts.some(({ type }) => type === "refusal")) return halfWay("refused", text);
      if (answer.status !== "completed") return halfWay("cut-off", text);
      const calls = answer.output.flatMap((item) => (item.type === "function_call" ? [callFromText(item.call_id, item.name, item.arguments)] : []));
      return { end: "whole", text, raw: answer.output, calls };
    },

    async models(secret, signal) {
      const page = await openaiClient(secret, address).models.list({ signal });
      return page.data
        .filter(({ id }) => !NO_CHAT.test(id))
        .sort((one, other) => other.created - one.created)
        .map(({ id }) => ({ id, label: id }));
    },
  };
}

export const openai = responses("https://api.openai.com/v1");
/** OpenAI sends what its model thought without being asked. xAI's pages say to ask for it. */
export const xai = responses("https://api.grok.com/v1", { include: ["reasoning.encrypted_content"] });

function itemsOf(turn: Turn): Item[] {
  switch (turn.role) {
    case "user":
      return [{ role: "user", content: turn.text }];
    case "own":
      return turn.raw as Item[];
    case "said":
      return [
        ...(turn.text ? [{ role: "assistant" as const, content: turn.text }] : []),
        ...turn.calls.map(({ id, name, args }) => ({ type: "function_call" as const, call_id: id, name, arguments: JSON.stringify(args) })),
      ];
    case "found":
      return turn.results.map((result) => ({ type: "function_call_output", call_id: result.id, output: foundText(result) }));
  }
}
