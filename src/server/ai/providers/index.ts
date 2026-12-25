import type { KeyProvider } from "@/lib/ai/providers";
import { anthropic } from "./anthropic";
import { google, openrouter } from "./chat-completions";
import { openai, xai } from "./responses";
import type { Adapter } from "./types";

/** A new provider is one line here, one in src/lib/ai/providers.ts and one in the cloud's `KeyProvider`. */
export const ADAPTERS: Record<KeyProvider, Adapter> = { ANTHROPIC: anthropic, OPENAI: openai, GOOGLE: google, XAI: xai, OPENROUTER: openrouter };
