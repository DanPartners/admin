import { createHash } from "node:crypto";
import type { Args, ConfirmReply, ConfirmRequest, ToolCall, ToolResult, Waiting } from "@/lib/ai/chat";
import { unturned } from "@/lib/api";
import { AiError } from "./ai-error";
import type { Cloud, CloudTool } from "./cloud";

/*
 * The cloud's tools, as a model gets them (DAN-281). `confirm` is never the
 * model's to give: it is taken out of what a model sees and out of what it
 * says, and put in again only once Dan has pressed Confirm on the card.
 */

export type ModelTool = Pick<CloudTool, "name" | "description" | "inputSchema">;

/** What a model asked for, before anybody has looked whether there is such a tool. */
export type AskedCall = Pick<ToolCall, "id" | "name" | "args" | "problem">;

/** The longest answer of a tool that a model gets, in characters. */
export const ANSWER_MAX = 60_000;
/** Look-ups at the same time. The cloud answers an admin 240 times a minute. */
const AT_ONCE = 6;

const CONFIRM = "confirm";

export function withoutConfirm(args: Args): Args {
  return Object.fromEntries(Object.entries(args).filter(([name]) => name !== CONFIRM));
}

/** The tools for a model, always in the same order: a provider's signature counts them. */
export function toolsForModel(tools: CloudTool[]): ModelTool[] {
  return tools.map(({ name, description, inputSchema }) => {
    const { properties, required, ...rest } = inputSchema;
    const needed = Array.isArray(required) ? required.filter((one) => one !== CONFIRM) : [];
    return { name, description, inputSchema: { ...rest, properties: withoutConfirm((properties ?? {}) as Args), ...(needed.length > 0 ? { required: needed } : {}) } };
  });
}

/** Names these rules and tools, for `Made`. */
export function setOf(rules: string, tools: ModelTool[]): string {
  return createHash("sha256").update(JSON.stringify([rules, tools])).digest("hex").slice(0, 16);
}

/** Every text in it without the marks that would show Dan other words than it has. */
function allUnturned<T>(value: T): T {
  if (typeof value === "string") return unturned(value) as T;
  if (Array.isArray(value)) return value.map(allUnturned) as T;
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(Object.entries(value).map(([name, inner]) => [unturned(name), allUnturned(inner)])) as T;
}

/**
 * A model's call, as it is looked up, shown and sent from here on: without a
 * `confirm`, and with nothing in it that would show Dan other words than the
 * cloud gets.
 */
export function readCall({ id, name, args, problem }: AskedCall, tools: CloudTool[]): ToolCall {
  const tool = tools.find((one) => one.name === name);
  const missing = tool ? undefined : `There is no tool called ${name}.`;
  return {
    id,
    name,
    args: withoutConfirm(allUnturned(args)),
    title: tool?.title ?? name,
    changes: tool?.readsOnly === false,
    ...((problem ?? missing) ? { problem: problem ?? missing } : {}),
  };
}

type Settled = { results: ToolResult[]; waiting: Waiting[] };

/** Runs the look-ups, and has the cloud write a card for every change. Nothing is changed here. */
export async function settle(calls: ToolCall[], cloud: Cloud): Promise<Settled> {
  const settled: Settled = { results: [], waiting: [] };
  const queue = [...calls];
  async function work() {
    for (let call = queue.shift(); call; call = queue.shift()) {
      if (call.problem) {
        settled.results.push(resultOf(call, { text: call.problem, isError: true }));
        continue;
      }
      const answer = await answerTo(call, cloud);
      if ("card" in answer) settled.waiting.push({ call, card: allUnturned(answer.card) });
      else settled.results.push(resultOf(call, answer));
    }
  }
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, calls.length) }, work));
  // In the order they were asked for, whichever came back first.
  const place = new Map(calls.map(({ id }, at) => [id, at]));
  const inOrder = (one: string, other: string) => (place.get(one) ?? 0) - (place.get(other) ?? 0);
  settled.results.sort((one, other) => inOrder(one.id, other.id));
  settled.waiting.sort((one, other) => inOrder(one.call.id, other.call.id));
  return settled;
}

/** A look-up that the cloud could not do is an answer too: the model reads why, and says so. Only a sign-in that has ended stops everything. */
async function answerTo(call: ToolCall, cloud: Cloud): Promise<Awaited<ReturnType<Cloud["call"]>>> {
  try {
    return await cloud.call(call.name, call.args);
  } catch (error) {
    if (!(error instanceof AiError) || error.status === 401) throw error;
    return { text: error.message, isError: true };
  }
}

/** One change, once Dan has pressed Confirm on its card. When the card would read otherwise by now, the cloud does nothing and sends the new one. */
export async function confirmed({ call, seal }: ConfirmRequest, cloud: Cloud): Promise<ConfirmReply> {
  const answer = await cloud.call(call.name, { ...withoutConfirm(call.args), [CONFIRM]: seal });
  return "card" in answer ? { card: allUnturned(answer.card) } : { result: resultOf(call, answer) };
}

export function resultOf({ id, name }: Pick<ToolCall, "id" | "name">, { text, isError }: { text: string; isError: boolean }): ToolResult {
  const whole = unturned(text);
  const cut = `${whole.slice(0, ANSWER_MAX)}\n[Cut here: the answer was too long. Ask for less at a time.]`;
  return { id, name, text: whole.length > ANSWER_MAX ? cut : whole, isError };
}
