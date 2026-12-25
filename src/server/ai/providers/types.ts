import type { ChatMessage, ModelChoice } from "@/lib/ai/chat";
import type { AskedCall, ModelTool } from "../tools";

/*
 * One provider, behind one shape (DAN-281). It turns the chat into the
 * provider's own form and the answer back, and knows nothing of Dan. Its
 * address is written in its file: no setting can send a key elsewhere.
 */

export type Ask = {
  /** Which of Dan's keys this is, and the key itself. */
  keyId: string;
  secret: string;
  model: string;
  rules: string;
  tools: ModelTool[];
  /** Names these rules and tools (`setOf`). */
  set: string;
  messages: ChatMessage[];
  signal: AbortSignal;
};

export type Answer = {
  /** The provider's own message, to be given back word for word. Null when it is not whole. */
  raw: unknown;
  text: string;
  calls: AskedCall[];
  /** `cut-off`: it stopped half way, or in a way that nobody here knows. `refused`: the model would not answer. */
  end: "whole" | "cut-off" | "refused";
};

export type Adapter = {
  /** One answer. It never runs a tool. */
  ask(ask: Ask): Promise<Answer>;
  /** The models that this key can chat with, as the provider lists them now. */
  models(secret: string, signal: AbortSignal): Promise<ModelChoice[]>;
};

/** The most that a model may write in one answer, with what it thinks. */
export const ANSWER_TOKENS = 16_000;

/**
 * For every provider's client: one more try after a busy signal, an end that
 * comes before the host's own, and never a word in the server's log, whatever
 * its settings say.
 */
export const CLIENT = { maxRetries: 1, timeout: 270_000, logLevel: "off" } as const;

/** An answer that is not whole. Its words are kept. Its tools never run. */
export const halfWay = (end: "cut-off" | "refused", text: string): Answer => ({ raw: null, text, calls: [], end });

/** The provider answered, and its answer is a fault in its own words. */
export class ProviderFault extends Error {
  override name = "ProviderFault";
}

/** A call whose arguments came as text. */
export function callFromText(id: string, name: string, text: string): AskedCall {
  try {
    const args: unknown = JSON.parse(text.trim() || "{}");
    if (typeof args === "object" && args !== null && !Array.isArray(args)) return { id, name, args: args as AskedCall["args"] };
  } catch {
    // Said below.
  }
  return { id, name, args: {}, problem: "The arguments could not be read. Send them again, as one JSON object." };
}

/** Models on the same list that cannot hold a chat. */
export const NO_CHAT = /embed|whisper|tts|audio|realtime|transcribe|voice|image|imagine|video|dall-e|sora|moderation|babbage|davinci|instruct/i;
