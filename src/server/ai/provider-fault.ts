import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { providerName, type KeyProvider } from "@/lib/ai/providers";
import { AiError } from "./ai-error";
import { ProviderFault } from "./providers/types";

/** The most of a provider's own words that is passed on. */
const WORDS_MAX = 300;
const NO_CREDIT = new Set(["insufficient_quota", "billing_error"]);
/** Google and xAI answer a wrong key with a 400. */
const WRONG_KEY = /api key not valid|pass a valid api key|(incorrect|invalid) api key/i;

/**
 * What went wrong at a provider, in words that Dan can act on (DAN-281). It is
 * never a 401, which would end the sign-in, and the key is never in it.
 * Anything else that went wrong is given back as it is.
 */
export function providerFault(error: unknown, provider: KeyProvider, secret: string): unknown {
  const name = providerName(provider);
  if (isTooSlow(error)) return new AiError(`${name} took too long to answer. Try again, or pick a faster model.`, 504, "provider_slow");
  if (error instanceof Anthropic.APIConnectionError || error instanceof OpenAI.APIConnectionError) {
    return new AiError(`${name} could not be reached. Try again in a minute.`, 502, "provider_away");
  }
  if (error instanceof ProviderFault) return theirWords(name, error.message, secret);
  if (!(error instanceof Anthropic.APIError || error instanceof OpenAI.APIError)) return error;

  const { status = 0, type } = error;
  const words = wordsIn(error.error);
  if (status === 402 || NO_CREDIT.has(type ?? "")) return new AiError(`The ${name} account has no credit left. Top it up there, or pick another key.`, 502, "provider_credit");
  if (status === 401 || WRONG_KEY.test(words)) {
    return new AiError(`${name} did not accept this key. It may have been deleted there, or copied wrong. Replace it on the AI keys page.`, 502, "provider_key");
  }
  if (status === 403) return new AiError(`${name} does not let this key use this model. Pick another model, or look there at what the key may do.`, 502, "provider_model");
  if (status === 404) return new AiError(`${name} does not have this model for this key. Pick another model.`, 502, "provider_model");
  if (status === 413) return new AiError("This chat has grown too long for the model. Start a new chat.", 502, "chat_too_long");
  if (status === 429) return new AiError(`${name} is getting too many requests from this key. Wait a minute and try again.`, 502, "provider_busy");
  if (status >= 500) return new AiError(`${name} is busy or down right now. Try again in a minute.`, 502, "provider_busy");
  return theirWords(name, words, secret);
}

/** Only where nothing but their own words says what is wrong. */
function theirWords(name: string, words: string, secret: string): AiError {
  const safe = words.replaceAll(secret, "[key]").trim();
  const said = safe.length > WORDS_MAX ? `${safe.slice(0, WORDS_MAX)}…` : safe;
  return new AiError(said ? `${name} refused the request. It said: ${said}` : `${name} refused the request.`, 502, "provider_refused");
}

/** Anthropic's client keeps the whole answer, with the fault inside it. OpenAI's keeps the fault, which at xAI is a bare sentence. */
function wordsIn(body: unknown): string {
  if (typeof body === "string") return body;
  const { message, error } = (body ?? {}) as { message?: unknown; error?: { message?: unknown } };
  const words = error?.message ?? message;
  return typeof words === "string" ? words : "";
}

/** Theirs, or our own limit. */
function isTooSlow(error: unknown): boolean {
  const kinds = [Anthropic.APIConnectionTimeoutError, OpenAI.APIConnectionTimeoutError, Anthropic.APIUserAbortError, OpenAI.APIUserAbortError];
  return kinds.some((kind) => error instanceof kind) || (error instanceof DOMException && error.name === "TimeoutError");
}
