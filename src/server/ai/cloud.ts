import type { Args, Card } from "@/lib/ai/chat";
import { PROVIDERS, type KeyProvider } from "@/lib/ai/providers";
import { AiError } from "./ai-error";

/*
 * What Ask AI asks the Dan cloud, with the sign-in of the admin who asked and
 * with nothing else (DAN-281). The tools are the cloud's: it decides who may
 * use them, writes the card for every change, and leaves email addresses and
 * phone numbers out of what a model reads.
 */

/** A tool as the cloud offers it. Its schema still has the `confirm` of a change. */
export type CloudTool = { name: string; title: string; description: string; inputSchema: Args; readsOnly: boolean };

/** What a tool answered. `card`: it changes something, and nothing has changed yet. */
export type ToolAnswer = { text: string; isError: boolean } | { card: Card };

/** A provider's key, for one request. It is in this object and nowhere else: never log it, keep it or send it on. */
export type OpenedKey = { provider: KeyProvider; secret: string };

export type Cloud = {
  openKey(id: string): Promise<OpenedKey>;
  /** The cloud's rules for an assistant, and its tools. */
  start(): Promise<{ instructions: string; tools: CloudTool[] }>;
  call(name: string, args: Args): Promise<ToolAnswer>;
};

/** The same number as the cloud's SECRET_MIN: a shorter one counts as none. */
const SECRET_MIN = 32;
/** A look-up over every shop takes the longest. */
const CLOUD_MS = 60_000;
const MCP_VERSION = "2025-11-25";

const NO_SECRET = "Ask AI is not set up yet: ADMIN_SERVER_SECRET is missing on this app's server, or is shorter than 32 characters.";

/** The status for a key that cannot be opened. The words are the cloud's. */
const KEY_STATUS: Record<string, number> = {
  unauthorized: 401,
  provider_key_not_found: 404,
  provider_key_unreadable: 409,
  rate_limited: 429,
  admin_secret_missing: 503,
  admin_server_only: 503,
  secrets_key: 503,
};

type Needs = { url: string; token: string; secret: string | undefined; signal?: AbortSignal };

export function cloudFor({ url, token, secret, signal }: Needs): Cloud {
  async function post(path: string, body: unknown, headers: Record<string, string> = {}): Promise<{ status: number; answer: unknown }> {
    const limit = AbortSignal.timeout(CLOUD_MS);
    try {
      const response = await fetch(`${url}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${token}`, ...headers },
        body: JSON.stringify(body),
        cache: "no-store",
        redirect: "error",
        signal: signal ? AbortSignal.any([signal, limit]) : limit,
      });
      return { status: response.status, answer: await response.json().catch(() => null) };
    } catch {
      throw limit.aborted ? new AiError("The Dan cloud did not answer in time. Try again.", 504, "no_answer") : new AiError("The Dan cloud could not be reached. Try again.", 502, "unreachable");
    }
  }

  /** One message to the cloud's tools. */
  async function rpc(method: string, params: unknown): Promise<Args> {
    const { status, answer } = await post("/mcp", { jsonrpc: "2.0", id: 1, method, params }, { "mcp-protocol-version": MCP_VERSION });
    const { result, error } = (answer ?? {}) as { result?: Args; error?: { code?: unknown; message?: string } };
    if (result) return result;
    if (error?.message) throw new AiError(error.message, status === 200 ? 502 : status, typeof error.code === "string" ? error.code : null);
    throw new AiError("The Dan cloud answered in a way that Ask AI could not read. Try again.", 502, "bad_answer");
  }

  return {
    async openKey(id) {
      const own = secret?.trim() ?? "";
      if (own.length < SECRET_MIN) throw new AiError(NO_SECRET, 503, "admin_secret_missing");
      const query = "mutation OpenKey($id: String!) { openProviderKey(id: $id) { provider secret } }";
      const { answer } = await post("/graphql", { query, variables: { id } }, { "x-admin-server-secret": own });
      const { data, errors } = (answer ?? {}) as { data?: { openProviderKey?: OpenedKey } | null; errors?: { message: string; extensions?: { code?: string } }[] };
      const refused = errors?.[0];
      if (refused) {
        const code = refused.extensions?.code ?? "error";
        throw new AiError(refused.message, KEY_STATUS[code] ?? 502, code);
      }
      const opened = data?.openProviderKey;
      if (!opened?.secret || !PROVIDERS.includes(opened.provider)) throw new AiError("The Dan cloud did not open the key. Try again.", 502, "bad_answer");
      return { provider: opened.provider, secret: opened.secret };
    },

    async start() {
      const [{ instructions }, { tools }] = await Promise.all([
        rpc("initialize", { protocolVersion: MCP_VERSION, capabilities: {}, clientInfo: { name: "dan-admin-ask-ai", version: "1" } }),
        rpc("tools/list", {}),
      ]);
      type Listed = { name: string; title?: string; description?: string; inputSchema?: Args; annotations?: { readOnlyHint?: boolean } };
      return {
        instructions: typeof instructions === "string" ? instructions : "",
        tools: ((tools ?? []) as Listed[]).map(({ name, title, description, inputSchema, annotations }) => ({
          name,
          title: title ?? name,
          description: description ?? "",
          inputSchema: inputSchema ?? { type: "object", properties: {} },
          readsOnly: annotations?.readOnlyHint === true,
        })),
      };
    },

    async call(name, args) {
      const { content, structuredContent, isError } = await rpc("tools/call", { name, arguments: args });
      const card = (structuredContent as { needsConfirm?: Card } | undefined)?.needsConfirm;
      if (card) return { card };
      const text = (Array.isArray(content) ? (content as { text?: string }[]) : []).map((part) => part.text ?? "").join("\n");
      return { text, isError: isError === true };
    },
  };
}
