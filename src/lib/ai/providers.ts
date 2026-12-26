/*
 * The AI providers that Ask AI can use (RK, 24 Dec 2026, DAN-281), by the
 * cloud's names and in the order they are offered. Where each one is reached
 * is fixed in src/server/ai/providers, and in no setting.
 */

export const PROVIDERS = ["ANTHROPIC", "OPENAI", "GOOGLE", "XAI", "OPENROUTER"] as const;
export type KeyProvider = (typeof PROVIDERS)[number];

type About = {
  name: string;
  /** Where Dan makes a key there. */
  keysAt: string;
  /** What else becomes of what is sent there. */
  also?: string;
};

export const ABOUT_PROVIDER: Record<KeyProvider, About> = {
  ANTHROPIC: { name: "Anthropic (Claude)", keysAt: "https://platform.claude.com/settings/keys" },
  OPENAI: { name: "OpenAI (GPT)", keysAt: "https://platform.openai.com/api-keys" },
  GOOGLE: {
    name: "Google Gemini",
    keysAt: "https://aistudio.google.com/apikey",
    also: "On Google's free tier, Google may use what you send to improve its products. Use a key with billing turned on.",
  },
  XAI: { name: "xAI (Grok)", keysAt: "https://console.x.ai" },
  OPENROUTER: {
    name: "OpenRouter",
    keysAt: "https://openrouter.ai/settings/keys",
    also: "OpenRouter passes the chat on to the company that runs the model you pick.",
  },
};

export const providerName = (provider: KeyProvider): string => ABOUT_PROVIDER[provider].name;

/**
 * Whether the cloud lets Ask AI read what people wrote when they asked to join
 * (`with_people_in_ask_ai` in its src/main.rs). Both are switched on once the
 * website's privacy page says that an AI provider may read it.
 */
export const READS_PEOPLE = false;

const LOOKED_UP = READS_PEOPLE ? "shops, orders without their customers, and what people wrote when they asked to join" : "shops, and orders without their customers";

/** Said where a chat begins, on the keys page and where a key is added. */
export const NOTICE = `Your messages and what Ask AI looks up go to the AI provider whose key is in use. That can be ${LOOKED_UP}. Email addresses and phone numbers are left out of what it looks up.`;
