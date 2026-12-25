import type { AssistantMessage, ChatMessage, ToolResult } from "@/lib/ai/chat";
import { asked } from "../rules";
import type { AskedCall } from "../tools";
import type { Ask } from "./types";

/**
 * The chat as one provider gets it. `own` is a message of its own, word for
 * word. `said` is the same from another one, in words and tool calls. `isNow`:
 * it belongs to the answer that is still being made.
 */
export type Turn =
  | { role: "user"; text: string }
  | { role: "own"; raw: unknown }
  | { role: "said"; text: string; calls: AskedCall[]; isNow: boolean }
  | { role: "found"; results: ToolResult[] };

/**
 * Whether a message can go back word for word. A provider signs what its model
 * thought, for one account and for the rules, the tools and the chat it was
 * thought with: with another key or other tools it would refuse the whole chat.
 */
export function isOwn({ raw, made }: AssistantMessage, { keyId, set }: Pick<Ask, "keyId" | "set">): boolean {
  return raw !== null && raw !== undefined && made.keyId === keyId && made.set === set;
}

/**
 * Turns the chat for a provider. The key, the model and even the provider may
 * have changed in the middle of it, so whatever is not its own is told in
 * words and tool calls. Such a call gets an id by its place in the chat: each
 * provider has its own form for them, and some give the same one twice.
 */
export function turnsOf(messages: ChatMessage[], own: (message: AssistantMessage) => boolean): Turn[] {
  const lastAsked = messages.findLastIndex(({ role }) => role === "user");
  /** The new id of each call of the last message, by its old one. Null: it went as it was. */
  let ids: Map<string, string> | null = null;
  return messages.flatMap((message, at): Turn[] => {
    switch (message.role) {
      case "user":
        return [{ role: "user", text: asked(message) }];
      case "assistant": {
        if (own(message)) {
          ids = null;
          return [{ role: "own", raw: message.raw }];
        }
        const calls = message.calls.map(({ name, args }, index) => ({ id: `call_${at}_${index}`, name, args }));
        ids = new Map(message.calls.map(({ id }, index) => [id, calls[index].id]));
        // Cut off before its first word, it has nothing to say.
        return message.text || calls.length > 0 ? [{ role: "said", text: message.text, calls, isNow: at > lastAsked }] : [];
      }
      case "tools":
        return message.results.length > 0 ? [{ role: "found", results: message.results.map((result) => ({ ...result, id: ids?.get(result.id) ?? result.id })) }] : [];
    }
  });
}
