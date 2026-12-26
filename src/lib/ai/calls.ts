import { AdminError, heardEnded } from "../api";
import { CHAT_MAX_BYTES, type ChatReply, type ChatRequest, type ConfirmReply, type ConfirmRequest, type ModelChoice } from "./chat";

/*
 * What the browser asks this app's own server for Ask AI (DAN-281), with the
 * sign-in in a header as in every call to the cloud. The server keeps nothing.
 */

/** A call that was refused, or that nobody answered. `status` is null when there was no answer. */
class RouteError extends AdminError {
  constructor(
    code: string,
    message: string,
    readonly status: number | null,
  ) {
    super(code, message);
  }
}

/** Words for what the host says by itself, before this app's own code has run. */
const HOST_WORDS: Record<number, [code: string, words: string]> = {
  413: ["chat_too_long", "This chat has grown too long. Start a new chat."],
  504: ["provider_slow", "The answer took too long. Try again, or pick a faster model."],
};

const JSON_HEADERS = { "content-type": "application/json" };

async function call<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  let body: { error?: string; code?: string } | null;
  try {
    response = await fetch(path, { ...init, headers: { ...init.headers, authorization: `Bearer ${token}` }, cache: "no-store", credentials: "omit" });
    body = await response.json().catch(() => null);
  } catch {
    throw new RouteError("unreachable", "The admin app's own server could not be reached. Check this device's connection, and try again.", null);
  }
  if (response.ok && body) return body as T;
  if (body?.code === "unauthorized") heardEnded(token);
  const [code, words] = HOST_WORDS[response.status] ?? ["app", "Something went wrong in the admin app. Try again."];
  throw new RouteError(body?.code ?? code, body?.error ?? words, response.status);
}

/** One step of a chat: the model answers once, and its look-ups are done. */
export async function askStep(token: string, request: ChatRequest, signal: AbortSignal): Promise<ChatReply> {
  const body = JSON.stringify(request);
  const [code, words] = HOST_WORDS[413];
  if (new Blob([body]).size > CHAT_MAX_BYTES) throw new RouteError(code, words, 413);
  return call(token, "/api/ai/chat", { method: "POST", headers: JSON_HEADERS, body, signal });
}

const UNSURE = "No answer came back, so this may or may not have happened. Look before you ask for it again.";

/** Dan's yes to one card. It never fails: whatever happened is what the assistant hears. */
export async function sayYes(token: string, { call: { id, name, args }, seal }: ConfirmRequest): Promise<ConfirmReply> {
  try {
    return await call(token, "/api/ai/confirm", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ call: { id, name, args }, seal }) });
  } catch (error) {
    const { status, message } = error as RouteError;
    // Refused before it reached the cloud's tools. Anything else may have been done all the same.
    if (status !== null && status < 500) return { result: { id, name, text: `${message} Nothing was changed.`, isError: true } };
    return { result: { id, name, text: UNSURE, isError: true, isUnsure: true } };
  }
}

/** The models that a key can use, as its provider lists them now. */
export const getModels = (token: string, keyId: string): Promise<ModelChoice[]> => call<{ models: ModelChoice[] }>(token, `/api/ai/models?key=${encodeURIComponent(keyId)}`).then(({ models }) => models);
