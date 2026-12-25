import type { KeyProvider } from "./providers";
import type { Subject } from "./subject";

/*
 * A chat with Ask AI, as this browser holds it and as the app's own server
 * reads it (DAN-281). The server keeps nothing, so the whole chat goes along
 * each time. It only ever grows: a provider signs what its model thought, and
 * the signature counts every word before it.
 */

export type Args = Record<string, unknown>;

/** A tool that the model asked for. */
export type ToolCall = {
  id: string;
  name: string;
  args: Args;
  /** What the tool is called, in the cloud's words. */
  title: string;
  /** It changes something, so it waits for Dan's Confirm. */
  changes: boolean;
  /** Why it could not be read. Such a call never runs. */
  problem?: string;
};

/** What came of a call, as the model reads it. */
export type ToolResult = {
  id: string;
  name: string;
  text: string;
  isError: boolean;
  /** Dan said no. */
  isDeclined?: boolean;
  /** No answer came back to a yes, so nobody here knows whether it was done. */
  isUnsure?: boolean;
};

export type UserMessage = {
  role: "user";
  text: string;
  /** What this screen shows for a ready question, whose own words are long. */
  label?: string;
  /** The day it was asked, in London: 2026-12-24. */
  day: string;
  /** What was open beside it. */
  about?: Subject;
};

/** What a message was made with. It goes back word for word only to the same (`isOwn` in src/server/ai/providers/turns.ts). */
export type Made = {
  keyId: string;
  provider: KeyProvider;
  model: string;
  /** Names the rules and the tools it was given. */
  set: string;
};

export type AssistantMessage = {
  role: "assistant";
  made: Made;
  /** The provider's own message, with what the model thought in it. Null when only its words are kept. */
  raw: unknown;
  text: string;
  calls: ToolCall[];
};

export type ToolsMessage = { role: "tools"; results: ToolResult[] };

export type ChatMessage = UserMessage | AssistantMessage | ToolsMessage;

/**
 * How an answer ended. `cut-off`: half way, or in a way that nobody here
 * knows, so none of its tools ran. `empty`: without a word.
 */
export type ChatStop = "done" | "tools" | "cut-off" | "refused" | "empty";

/**
 * What a change will do, in the cloud's own words and from its own records,
 * never the model's. It is for this screen alone: the emails in it are whole,
 * and `seal` is the yes that the cloud wants to see again (`confirm`).
 */
export type Card = {
  title: string;
  about: { kind: string; id: string; name: string; detail: string }[];
  will: string[];
  button: string;
  danger: boolean;
  seal: string;
};

/** A change that waits for Dan. Nothing has happened yet. */
export type Waiting = { call: ToolCall; card: Card };

export type ChatRequest = { keyId: string; model: string; messages: ChatMessage[] };
export type ChatReply = {
  message: AssistantMessage;
  /** What its look-ups found, and why a call could not be made. */
  results: ToolResult[];
  waiting: Waiting[];
  stop: ChatStop;
};

export type ConfirmRequest = { call: Pick<ToolCall, "id" | "name" | "args">; seal: string };
/** What came of it, or the card as it reads by now: then nothing was done. */
export type ConfirmReply = { result: ToolResult } | { card: Card };

export type ModelChoice = { id: string; label: string };

/** The host takes no request over 4.5 MB. A chat that comes near it has to begin again. */
export const CHAT_MAX_BYTES = 4_000_000;
