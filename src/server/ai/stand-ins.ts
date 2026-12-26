import { vi } from "vitest";
import type { AssistantMessage, Card, ChatMessage, ToolCall, UserMessage } from "@/lib/ai/chat";
import type { Cloud, CloudTool } from "./cloud";
import type { Answer } from "./providers/types";

/*
 * For the unit tests only: a cloud and a provider that say what a test tells
 * them to. Nothing here reaches the network, and every key is made up.
 */

export const SIGN_IN = "dadm_made-up-sign-in";
export const SECRET = "made-up-secret-of-the-admin-server";
export const PROVIDER_KEY = "sk-made-up-key-0123456789";

export const TOOLS: CloudTool[] = [
  {
    name: "get_shop",
    title: "Get a shop",
    description: "One shop.",
    inputSchema: { type: "object", properties: { shop: { type: "string", maxLength: 64 } }, required: ["shop"], additionalProperties: false },
    readsOnly: true,
  },
  { name: "overview", title: "Overview", description: "Everything at a glance.", inputSchema: { type: "object", properties: {}, additionalProperties: false }, readsOnly: true },
  {
    name: "suspend_shop",
    title: "Suspend a shop",
    description: "Stops a shop.",
    inputSchema: { type: "object", properties: { shop: { type: "string" }, confirm: { type: "string" } }, required: ["shop", "confirm"], additionalProperties: false },
    readsOnly: false,
  },
];

export const CARD: Card = {
  title: "Suspend Lotus House",
  about: [{ kind: "shop", id: "shop_1", name: "Lotus House", detail: "lotus-house" }],
  will: ["Customers can no longer order there."],
  button: "Suspend",
  danger: true,
  seal: "a".repeat(64),
};

export function cloudStandIn(change: Partial<Cloud> = {}) {
  return {
    openKey: vi.fn(async () => ({ provider: "ANTHROPIC" as const, secret: PROVIDER_KEY })),
    start: vi.fn(async () => ({ instructions: "The cloud's own rules.", tools: TOOLS })),
    call: vi.fn(async (name: string) => (name === "suspend_shop" ? { card: CARD } : { text: `{"from":"${name}"}`, isError: false })),
    ...change,
  };
}

export const asks = (name: string, args: ToolCall["args"] = {}, id = `call-${name}`) => ({ id, name, args });

export const whole = (change: Partial<Answer>): Answer => ({ raw: [{ type: "text" }], text: "", calls: [], end: "whole", ...change });

export const fromDan = (text: string, change: Partial<UserMessage> = {}): UserMessage => ({ role: "user", text, day: "2026-12-24", ...change });

export function fromModel(change: Partial<AssistantMessage> = {}): AssistantMessage {
  return { role: "assistant", made: { keyId: "key-1", provider: "ANTHROPIC", model: "model-1", set: "set-1" }, raw: null, text: "", calls: [], ...change };
}

/** A look-up as it stands in a chat, asked for by some provider in its own form. */
export function lookedUp(id: string, change: Partial<AssistantMessage> = {}): ChatMessage[] {
  const call: ToolCall = { id, name: "get_shop", args: { shop: "lotus-house" }, title: "Get a shop", changes: false };
  return [
    fromModel({ text: "I look it up.", calls: [call], ...change }),
    { role: "tools", results: [{ id, name: "get_shop", text: "It is open.", isError: false }] },
  ];
}

type Sent = { url: string; headers: Headers; body: Record<string, unknown> };

/** Takes the place of the network. What was sent is in the list that comes back. */
export function network(answer: (sent: Sent) => { status?: number; body: unknown }): Sent[] {
  const all: Sent[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string | URL | Request, init: RequestInit = {}) => {
      const sent = { url: String(url instanceof Request ? url.url : url), headers: new Headers(init.headers), body: init.body ? JSON.parse(String(init.body)) : {} };
      all.push(sent);
      const { status = 200, body } = answer(sent);
      return Response.json(body, { status });
    }),
  );
  return all;
}
