import Anthropic from "@anthropic-ai/sdk";
import { isOwn, turnsOf, type Turn } from "./turns";
import { ANSWER_TOKENS, CLIENT, halfWay, type Adapter, type Answer } from "./types";

const ADDRESS = "https://api.anthropic.com";

function clientFor(secret: string): Anthropic {
  return new Anthropic({ ...CLIENT, apiKey: secret, baseURL: ADDRESS, openTelemetry: { traces: false, propagation: false } });
}

/**
 * Claude, through the Messages API. How much it thinks and how freely it
 * writes are left to the model: some refuse a request that sets them, and Dan
 * may pick any model that the key can use.
 */
export const anthropic: Adapter = {
  async ask(ask) {
    const answer = await clientFor(ask.secret).messages.create(
      {
        model: ask.model,
        max_tokens: ANSWER_TOKENS,
        system: ask.rules,
        tools: ask.tools.map(({ name, description, inputSchema }) => ({ name, description, input_schema: inputSchema as Anthropic.Tool.InputSchema })),
        messages: turnsOf(ask.messages, (message) => isOwn(message, ask)).map(messageOf),
        // The chat goes along whole each time: what has not changed is read again at a lower price.
        cache_control: { type: "ephemeral" },
      },
      { signal: ask.signal },
    );
    const text = answer.content.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("\n\n");
    const end = endOf(answer.stop_reason);
    if (end !== "whole") return halfWay(end, text);
    return {
      end,
      text,
      // It takes no message back that has nothing in it.
      raw: answer.content.length > 0 ? answer.content : null,
      calls: answer.content.flatMap((part) => (part.type === "tool_use" ? [{ id: part.id, name: part.name, args: (part.input ?? {}) as Record<string, unknown> }] : [])),
    };
  },

  async models(secret, signal) {
    const page = await clientFor(secret).models.list({ limit: 100 }, { signal });
    return page.data.filter(({ lifecycle }) => lifecycle !== "retired").map(({ id, display_name }) => ({ id, label: display_name || id }));
  },
};

/** An end that nobody here knows counts as cut off, so that no tool runs after it. */
function endOf(reason: string | null): Answer["end"] {
  switch (reason) {
    case "tool_use":
    case "end_turn":
    case "stop_sequence":
      return "whole";
    case "refusal":
      return "refused";
    default:
      return "cut-off";
  }
}

function messageOf(turn: Turn): Anthropic.MessageParam {
  switch (turn.role) {
    case "user":
      return { role: "user", content: turn.text };
    case "own":
      return { role: "assistant", content: turn.raw as Anthropic.ContentBlockParam[] };
    case "said":
      return {
        role: "assistant",
        content: [
          ...(turn.text ? [{ type: "text" as const, text: turn.text }] : []),
          ...turn.calls.map(({ id, name, args }) => ({ type: "tool_use" as const, id, name, input: args })),
        ],
      };
    case "found":
      return {
        role: "user",
        content: turn.results.map(({ id, text, isError }) => ({ type: "tool_result" as const, tool_use_id: id, content: text, ...(isError ? { is_error: true } : {}) })),
      };
  }
}
