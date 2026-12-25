import { when } from "../format";
import { inboxPath } from "../inbox";
import { shopPath } from "../shop";
import type { Card, ToolCall, ToolResult } from "./chat";
import { callKey, MAX_STEPS, type ConversationState, type Halt, type WaitingChange } from "./conversation";

/* What the chat with Ask AI shows for each state of it (DAN-281). The components only draw. */

/** What came of a change. `unsure`: no answer came back to the yes. */
export type Outcome = "made" | "declined" | "failed" | "unsure";

export type ChatItem = { key: string } & (
  | { kind: "question" | "answer"; text: string }
  | { kind: "lookup"; call: ToolCall; result: ToolResult }
  /** A change that waits for Dan. */
  | { kind: "card"; change: WaitingChange }
  /** A change that Dan has answered. A call that could not be made never had a card. */
  | { kind: "change"; call: ToolCall; card: Card | null; result: ToolResult; outcome: Outcome }
);

export const OUTCOMES: Record<Outcome, string> = { made: "Done", declined: "Not done. You said no", failed: "Not done", unsure: "Not known" };

/** Why nothing moves, and the button that lets it go on, where one can. */
export const HALTS: Record<Halt, { words: string; goOn: string | null }> = {
  "cut-off": { words: "The answer stopped before its end.", goOn: "Go on" },
  refused: { words: "The model would not answer this. Put it another way, or pick another model.", goOn: null },
  empty: { words: "The model sent nothing back.", goOn: "Ask again" },
  stopped: { words: "Stopped.", goOn: "Go on" },
  "many-steps": { words: `It has taken ${MAX_STEPS} steps and has no answer yet. Shall it go on?`, goOn: "Let it go on" },
};

/** Faults that are put right on the page AI keys. */
export const NEEDS_KEYS: readonly string[] = ["provider_key", "provider_key_not_found", "provider_key_unreadable"];

export function chatItems({ messages, settled, waiting, answered }: Pick<ConversationState, "messages" | "settled" | "waiting" | "answered">): ChatItem[] {
  return messages.flatMap((message, at): ChatItem[] => {
    if (message.role === "tools") return [];
    if (message.role === "user") return [{ key: `${at}`, kind: "question", text: message.label ?? message.text }];
    const next = messages[at + 1];
    const results = next?.role === "tools" ? next.results : settled;
    const calls = message.calls.flatMap((call): ChatItem[] => {
      const key = callKey(at, call);
      const result = results.find(({ id }) => id === call.id);
      if (result) return [call.changes ? { key, kind: "change", call, card: answered[key] ?? null, result, outcome: outcomeOf(result) } : { key, kind: "lookup", call, result }];
      const change = waiting.find((one) => one.call.id === call.id);
      return change ? [{ key, kind: "card", change }] : [];
    });
    return message.text ? [{ key: `${at}`, kind: "answer", text: message.text }, ...calls] : calls;
  });
}

function outcomeOf({ isError, isDeclined, isUnsure }: ToolResult): Outcome {
  if (isDeclined) return "declined";
  if (isUnsure) return "unsure";
  return isError ? "failed" : "made";
}

/** A value and what it is called. */
export type Fact = { name: string; value: string };

/** "ordersToday" and "orders_today" both read "Orders today". */
export function nameInWords(name: string): string {
  const words = name.replace(/_/g, " ").replace(/([a-z\d])([A-Z])/g, "$1 $2").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Every value that a call sends, whole. */
export const sent = (args: Record<string, unknown>): Fact[] => Object.entries(args).map(([name, value]) => ({ name: nameInWords(name), value: whole(value) }));

function whole(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return typeof value === "object" && value !== null ? JSON.stringify(value, null, 2) : String(value ?? "None");
}

/** A summary has no more lines than this. All of the answer is one press further. */
const MOST_FACTS = 12;

/** A look-up's answer in a few lines: its own values, and how many are in its lists. None for one that is in words. */
export function inShort(text: string): Fact[] {
  const data = parsed(text);
  if (!isRecord(data)) return [];
  const [first, ...others] = Object.values(data);
  // An answer about one thing, such as { shop: { … } }, is told by what is in that.
  const told = others.length === 0 && isRecord(first) ? first : data;
  return Object.entries(told)
    .flatMap(([name, value]) => {
      const words = briefly(value);
      return words ? [{ name: nameInWords(name), value: words }] : [];
    })
    .slice(0, MOST_FACTS);
}

function briefly(value: unknown): string {
  if (Array.isArray(value)) return value.length > 0 && value.length <= 3 && value.every((one) => typeof one === "string") ? value.join(", ") : `${value.length}`;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value)) return when(value);
  // What is nested deeper is left to the whole answer, and what is missing says nothing here.
  return typeof value === "object" || value === undefined ? "" : whole(value);
}

/** The most of a tool's answer that is shown. The model had all of it. */
const SHOWN_MAX = 4_000;

/** A tool's whole answer: data with a line for each part, and words as they are. */
export function laidOut(text: string): string {
  const data = parsed(text);
  const lines = data === undefined ? text : JSON.stringify(data, null, 2);
  return lines.length > SHOWN_MAX ? `${lines.slice(0, SHOWN_MAX)}\n…` : lines;
}

function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Where a shop, a person or a domain on a card is in this app. */
export function pathOf({ kind, id }: Card["about"][number]): string | null {
  switch (kind) {
    case "shop":
      return shopPath({ id, addressName: null });
    case "person":
      return `/people/${id}`;
    case "domain":
      return inboxPath({ tab: "domains", open: id });
    default:
      return null;
  }
}

/** The pages of this app that an answer may point at. */
const PAGES = /^\/($|(shops|people|inbox|activity|terms|ai|ai-keys)(\/|$))/;

/**
 * Where a link in an answer may lead, or null. An answer can repeat what a
 * stranger wrote, so it never links outside this app: such a link could carry
 * what the assistant has read to somebody else.
 */
export function linkOf(href: string | undefined): string | null {
  const here = "https://app.invalid";
  if (!href?.startsWith("/") || !URL.canParse(href, here)) return null;
  const { origin, pathname, search } = new URL(href, here);
  return origin === here && PAGES.test(pathname) ? `${pathname}${search}` : null;
}
