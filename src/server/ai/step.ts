import type { ChatReply, ChatRequest, ChatStop } from "@/lib/ai/chat";
import type { KeyProvider } from "@/lib/ai/providers";
import type { Cloud } from "./cloud";
import { providerFault } from "./provider-fault";
import type { Adapter, Answer } from "./providers/types";
import { rulesWith } from "./rules";
import { readCall, settle, setOf, toolsForModel } from "./tools";

type Needs = { chat: ChatRequest; cloud: Cloud; adapterFor: (provider: KeyProvider) => Adapter; signal: AbortSignal };

/**
 * One step of a chat (DAN-281): the model answers once, and what it asked to
 * look up is looked up. A change comes back as a card, and is not made. The
 * browser asks for the next step, so Dan sees each one as it lands and can
 * stop in between.
 */
export async function step({ chat: { keyId, model, messages }, cloud, adapterFor, signal }: Needs): Promise<ChatReply> {
  const [{ provider, secret }, { instructions, tools }] = await Promise.all([cloud.openKey(keyId), cloud.start()]);
  const rules = rulesWith(instructions);
  const given = toolsForModel(tools);
  const set = setOf(rules, given);
  const answer = await adapterFor(provider)
    .ask({ keyId, secret, model, rules, tools: given, set, messages, signal })
    .catch((error: unknown) => {
      throw providerFault(error, provider, secret);
    });
  const calls = answer.calls.map((call) => readCall(call, tools));
  const stop = stopOf(answer);
  const message = { role: "assistant" as const, made: { keyId, provider, model, set }, raw: stop === "empty" ? null : answer.raw, text: answer.text, calls };
  return { message, stop, ...(await settle(calls, cloud)) };
}

function stopOf({ end, text, calls }: Answer): ChatStop {
  if (end !== "whole") return end;
  if (calls.length > 0) return "tools";
  return text.trim() ? "done" : "empty";
}
