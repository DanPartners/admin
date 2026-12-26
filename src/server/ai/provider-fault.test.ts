import { afterEach, describe, expect, it, vi } from "vitest";
import type { KeyProvider } from "@/lib/ai/providers";
import type { AiError } from "./ai-error";
import { providerFault } from "./provider-fault";
import { ADAPTERS } from "./providers";
import { ProviderFault } from "./providers/types";
import { fromDan, PROVIDER_KEY } from "./stand-ins";

afterEach(() => {
  vi.unstubAllGlobals();
});

/** What Dan reads when the provider answers like this. Each client tries once more after a busy signal, without a wait here. */
async function faultOf(provider: KeyProvider, answer: () => Promise<Response>, signal = new AbortController().signal): Promise<AiError> {
  vi.stubGlobal("fetch", vi.fn(answer));
  const ask = { keyId: "key-1", secret: PROVIDER_KEY, model: "model-1", rules: "", tools: [], set: "", messages: [fromDan("Hello")], signal };
  const error = await ADAPTERS[provider].ask(ask).then(
    () => null,
    (caught: unknown) => providerFault(caught, provider, PROVIDER_KEY),
  );
  return error as AiError;
}

const refusal = (status: number, body: unknown) => async () => Response.json(body, { status, headers: { "retry-after-ms": "1" } });

describe.each(["ANTHROPIC", "OPENAI", "GOOGLE", "XAI", "OPENROUTER"] as const)("a fault at %s", (provider) => {
  it.each([
    [401, "provider_key", "did not accept this key"],
    [402, "provider_credit", "has no credit left"],
    [403, "provider_model", "does not let this key use this model"],
    [404, "provider_model", "does not have this model"],
    [413, "chat_too_long", "Start a new chat"],
    [429, "provider_busy", "too many requests"],
    [500, "provider_busy", "busy or down"],
    [529, "provider_busy", "busy or down"],
  ])("%i is told in words that Dan can act on", async (status, code, words) => {
    const fault = await faultOf(provider, refusal(status, { error: { message: "Their own words.", type: "some_error" } }));
    // Never a 401: that would end Dan's own sign-in.
    expect(fault).toMatchObject({ name: "AiError", status: 502, code, message: expect.stringContaining(words) });
    expect(fault.message).not.toContain("Their own words.");
  });

  it("is told in their own words where nothing else says what is wrong, without the key", async () => {
    const fault = await faultOf(provider, refusal(400, { error: { message: `Bad setting for ${PROVIDER_KEY}. ${"x".repeat(400)}` } }));
    expect(fault).toMatchObject({ status: 502, code: "provider_refused" });
    expect(fault.message).toContain("refused the request. It said: Bad setting for [key].");
    expect(fault.message).not.toContain(PROVIDER_KEY);
    expect(fault.message.length).toBeLessThan(400);
  });

  it("is a provider that cannot be reached, or takes too long", async () => {
    await expect(faultOf(provider, () => Promise.reject(new TypeError("fetch failed")))).resolves.toMatchObject({ status: 502, code: "provider_away" });
    const limit = new AbortController();
    limit.abort(new DOMException("too long", "TimeoutError"));
    await expect(faultOf(provider, refusal(200, {}), limit.signal)).resolves.toMatchObject({ status: 504, code: "provider_slow" });
  });
});

it("knows an account without credit by its kind as well", async () => {
  await expect(faultOf("OPENAI", refusal(429, { error: { message: "You exceeded your quota.", type: "insufficient_quota" } }))).resolves.toMatchObject({ code: "provider_credit" });
  await expect(faultOf("ANTHROPIC", refusal(400, { type: "error", error: { message: "Billing.", type: "billing_error" } }))).resolves.toMatchObject({ code: "provider_credit" });
});

it("knows a wrong key that is not called a 401", async () => {
  // Google sends its faults as a list of one.
  await expect(faultOf("GOOGLE", refusal(400, [{ error: { code: 400, message: "API key not valid. Please pass a valid API key." } }]))).resolves.toMatchObject({ code: "provider_key" });
  await expect(faultOf("GOOGLE", refusal(400, { error: { code: 400, message: "Please pass a valid API key", status: "INVALID_ARGUMENT" } }))).resolves.toMatchObject({ code: "provider_key" });
  // xAI's fault is a bare sentence.
  await expect(faultOf("XAI", refusal(400, { code: "invalid-argument", error: "Incorrect API key provided. You can obtain an API key from https://console.x.ai." }))).resolves.toMatchObject({ code: "provider_key" });
  await expect(faultOf("XAI", refusal(400, { code: "invalid-argument", error: "The model does not exist." }))).resolves.toMatchObject({ code: "provider_refused", message: expect.stringContaining("It said: The model does not exist.") });
});

it("tells a fault inside an answer, and leaves one of our own as it is", () => {
  expect(providerFault(new ProviderFault("The model is gone."), "OPENROUTER", PROVIDER_KEY)).toMatchObject({ code: "provider_refused", message: "OpenRouter refused the request. It said: The model is gone." });
  const own = new TypeError("undefined is not a function");
  expect(providerFault(own, "OPENROUTER", PROVIDER_KEY)).toBe(own);
});
