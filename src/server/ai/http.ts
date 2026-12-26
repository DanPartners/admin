import { CHAT_MAX_BYTES, type ChatMessage, type ChatRequest, type ConfirmRequest, type Made, type ToolCall, type ToolResult } from "@/lib/ai/chat";
import { PROVIDERS, type KeyProvider } from "@/lib/ai/providers";
import { isSubject } from "@/lib/ai/subject";
import { AiError } from "./ai-error";
import type { Cloud } from "./cloud";
import { providerFault } from "./provider-fault";
import type { Adapter } from "./providers/types";
import { dayInWords } from "./rules";
import { step } from "./step";
import { confirmed } from "./tools";

/*
 * The app's own three routes for Ask AI (DAN-281). They keep nothing: the chat
 * comes from the browser each time, and so does the sign-in, in a header that
 * no page of another site can send. A fault is `{ error, code }`, in words for
 * Dan.
 */

/** What the routes need from outside, so that a test can stand in for it. */
export type Access = {
  /** The cloud, with this admin's sign-in. */
  cloudFor(token: string, signal?: AbortSignal): Cloud;
  adapterFor(provider: KeyProvider): Adapter;
};

/** The host ends a route after 300 seconds. This leaves time to say why. */
const LIMIT_MS = 270_000;

/** One step of a chat, with the key and the model that Dan picked for it. */
export const handleChat = (request: Request, access: Access): Promise<Response> =>
  answer(async () => {
    const token = signInOf(request);
    const chat = readChat(await ownJson(request));
    const signal = limited(request);
    return step({ chat, cloud: access.cloudFor(token, signal), adapterFor: access.adapterFor, signal });
  });

/** One change that Dan said yes to. It goes on when the browser goes away: half of a change is worse than one that nobody saw end. */
export const handleConfirm = (request: Request, access: Access): Promise<Response> =>
  answer(async () => {
    const token = signInOf(request);
    return confirmed(readConfirm(await ownJson(request)), access.cloudFor(token));
  });

/** The models that a key can use, as its provider lists them now. */
export const handleModels = (request: Request, access: Access): Promise<Response> =>
  answer(async () => {
    const token = signInOf(request);
    if (!isOwnSite(request)) throw NOT_OURS;
    const keyId = new URL(request.url).searchParams.get("key") ?? "";
    if (!KEY_ID.test(keyId)) throw new AiError("Pick a key first.", 400, "bad_key");
    const signal = limited(request);
    const { provider, secret } = await access.cloudFor(token, signal).openKey(keyId);
    try {
      return { models: await access.adapterFor(provider).models(secret, signal) };
    } catch (error) {
      throw providerFault(error, provider, secret);
    }
  });

async function answer(work: () => Promise<unknown>): Promise<Response> {
  const say = (body: unknown, status: number) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
  try {
    return say(await work(), 200);
  } catch (error) {
    if (error instanceof AiError) return say({ error: error.message, code: error.code }, error.status);
    // Its words can hold what was asked, or a key.
    console.error("Ask AI stopped:", error instanceof Error ? error.name : typeof error);
    return say({ error: "Something went wrong in the admin app. Try again.", code: "app" }, 500);
  }
}

// ------------------------------------------------------- who asks

const NOT_OURS = new AiError("Only the admin app may ask this.", 403, "not_ours");

/** The admin's own sign-in. Whether it still holds is the cloud's to say. */
function signInOf(request: Request): string {
  const token = /^Bearer (dadm_[\x21-\x7e]{1,200})$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) throw new AiError("Sign in again.", 401, "unauthorized");
  return token;
}

/** Whether a page of this app sent it. A browser says where a request comes from, and no page can change that. */
function isOwnSite(request: Request, mustSay = false): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site !== null && site !== "same-origin") return false;
  const origin = request.headers.get("origin");
  if (origin === null) return !mustSay;
  return URL.canParse(origin) && new URL(origin).host === request.headers.get("host");
}

async function ownJson(request: Request): Promise<unknown> {
  if (!isOwnSite(request, true)) throw NOT_OURS;
  if (!/^application\/json\b/i.test(request.headers.get("content-type") ?? "")) throw new AiError("Send JSON.", 415, "not_json");
  const body = await request.text();
  if (new TextEncoder().encode(body).length > CHAT_MAX_BYTES) throw new AiError("This chat has grown too long. Start a new chat.", 413, "chat_too_long");
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}

/** Dan pressing Stop, or the time limit, whichever comes first. */
const limited = (request: Request): AbortSignal => AbortSignal.any([request.signal, AbortSignal.timeout(LIMIT_MS)]);

// ------------------------------------------------------- what is asked

const KEY_ID = /^[\w-]{1,64}$/;

const isText = (value: unknown): value is string => typeof value === "string";
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

function readChat(body: unknown): ChatRequest {
  if (isRecord(body)) {
    const { keyId, model, messages } = body;
    if (isText(keyId) && KEY_ID.test(keyId) && isText(model) && /^\S{1,200}$/.test(model) && isChat(messages)) return { keyId, model, messages };
  }
  throw new AiError("This chat could not be read. Start a new chat.", 400, "bad_chat");
}

function readConfirm(body: unknown): ConfirmRequest {
  if (isRecord(body)) {
    const { call, seal } = body;
    if (isText(seal) && isRecord(call) && isCall(call)) return { call: { id: call.id, name: call.name, args: call.args }, seal };
  }
  throw new AiError("This change could not be read. Ask for it again.", 400, "bad_change");
}

/** A chat begins with Dan, and a model answers Dan or its tools, never itself. */
function isChat(value: unknown): value is ChatMessage[] {
  if (!Array.isArray(value) || !value.every(isMessage)) return false;
  return value.at(0)?.role === "user" && value.at(-1)?.role !== "assistant";
}

function isMessage(value: unknown): value is ChatMessage {
  if (!isRecord(value)) return false;
  switch (value.role) {
    case "user":
      return isText(value.text) && isText(value.day) && dayInWords(value.day) !== null && (value.about === undefined || isSubject(value.about));
    case "assistant":
      return isText(value.text) && isMade(value.made) && Array.isArray(value.calls) && value.calls.every(isCall);
    case "tools":
      return Array.isArray(value.results) && value.results.every(isResult);
    default:
      return false;
  }
}

function isMade(value: unknown): value is Made {
  return isRecord(value) && [value.keyId, value.model, value.set].every(isText) && PROVIDERS.some((provider) => provider === value.provider);
}

function isCall(value: unknown): value is Pick<ToolCall, "id" | "name" | "args"> {
  return isRecord(value) && isText(value.id) && isText(value.name) && isRecord(value.args);
}

function isResult(value: unknown): value is ToolResult {
  return isRecord(value) && isText(value.id) && isText(value.name) && isText(value.text) && typeof value.isError === "boolean";
}
