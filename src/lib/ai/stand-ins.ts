import type { ProviderKey } from "../api";
import type { AssistantMessage, Card, ChatReply, ToolCall, ToolResult, Waiting } from "./chat";

/* Parts of a chat for the unit tests. No code of the app takes anything from here. */

export const aKey = (over: Partial<ProviderKey> = {}): ProviderKey => ({
  id: "k1",
  provider: "ANTHROPIC",
  label: "Ours",
  last4: "0001",
  defaultModel: "model-a",
  isDefault: true,
  addedBy: "admin@dan.example",
  addedAt: "2026-12-24T10:00:00.000Z",
  replacedBy: null,
  replacedAt: null,
  lastUsedAt: null,
  ...over,
});

export const aCall = (id: string, over: Partial<ToolCall> = {}): ToolCall => ({ id, name: "get_shop", args: { shop: "s1" }, title: "Get a shop", changes: false, ...over });
export const aChange = (id: string, over: Partial<ToolCall> = {}): ToolCall => aCall(id, { name: "suspend_shop", title: "Suspend a shop", changes: true, ...over });
export const aResult = (id: string, over: Partial<ToolResult> = {}): ToolResult => ({ id, name: "get_shop", text: "{}", isError: false, ...over });

export const aCard = (over: Partial<Card> = {}): Card => ({
  title: "Suspend Lotus House",
  about: [{ kind: "shop", id: "s1", name: "Lotus House", detail: "lotus-house.dan.example" }],
  will: ["Customers can no longer order."],
  button: "Suspend",
  danger: true,
  seal: "seal-1",
  ...over,
});

export const aMessage = (text: string, calls: ToolCall[] = []): AssistantMessage => ({ role: "assistant", made: { keyId: "k1", provider: "ANTHROPIC", model: "model-a", set: "set-1" }, raw: null, text, calls });

export const says = (text: string, over: Partial<ChatReply> = {}): ChatReply => ({ message: aMessage(text), results: [], waiting: [], stop: "done", ...over });
export const looksUp = (id: string): ChatReply => ({ message: aMessage("", [aCall(id)]), results: [aResult(id)], waiting: [], stop: "tools" });
export function asksFor(...ids: string[]): ChatReply {
  const calls = ids.map((id) => aChange(id));
  return { message: aMessage("", calls), results: [], waiting: calls.map((call): Waiting => ({ call, card: aCard({ seal: `seal-${call.id}` }) })), stop: "tools" };
}
