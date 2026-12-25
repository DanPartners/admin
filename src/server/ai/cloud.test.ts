import { afterEach, describe, expect, it, vi } from "vitest";
import { cloudFor } from "./cloud";
import { CARD, network, PROVIDER_KEY, SECRET, SIGN_IN } from "./stand-ins";

const URL = "https://cloud.example";
const cloud = (secret: string | undefined = SECRET) => cloudFor({ url: URL, token: SIGN_IN, secret });
const opened = (provider = "ANTHROPIC") => ({ body: { data: { openProviderKey: { provider, secret: PROVIDER_KEY } } } });
const said = (result: unknown) => ({ body: { jsonrpc: "2.0", id: 1, result } });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("opening a provider's key", () => {
  it("shows the cloud both the admin's sign-in and the server's secret", async () => {
    const sent = network(() => opened());
    await expect(cloud().openKey("key-1")).resolves.toEqual({ provider: "ANTHROPIC", secret: PROVIDER_KEY });
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe(`${URL}/graphql`);
    expect(sent[0].headers.get("authorization")).toBe(`Bearer ${SIGN_IN}`);
    expect(sent[0].headers.get("x-admin-server-secret")).toBe(SECRET);
    expect(sent[0].body.variables).toEqual({ id: "key-1" });
  });

  it.each([undefined, "", "too-short", ` ${"x".repeat(31)} `])("asks for nothing while the server has no proper secret (%j)", async (secret) => {
    const sent = network(() => opened());
    // Not through `cloud`, whose default would take the place of undefined.
    const { openKey } = cloudFor({ url: URL, token: SIGN_IN, secret });
    await expect(openKey("key-1")).rejects.toMatchObject({ status: 503, code: "admin_secret_missing", message: expect.stringContaining("ADMIN_SERVER_SECRET is missing on this app's server") });
    expect(sent).toHaveLength(0);
  });

  it.each([
    ["unauthorized", 401],
    ["provider_key_not_found", 404],
    ["provider_key_unreadable", 409],
    ["rate_limited", 429],
    ["admin_secret_missing", 503],
    ["admin_server_only", 503],
    ["secrets_key", 503],
    ["something_new", 502],
  ])("passes on the cloud's words for %s", async (code, status) => {
    network(() => ({ body: { data: null, errors: [{ message: "The cloud's words.", extensions: { code } }] } }));
    await expect(cloud().openKey("key-1")).rejects.toMatchObject({ status, code, message: "The cloud's words." });
  });

  it("refuses a provider that this app does not know", async () => {
    network(() => opened("SOMEBODY_ELSE"));
    await expect(cloud().openKey("key-1")).rejects.toMatchObject({ status: 502 });
  });

  it("says so when the cloud is silent, and never says the secret", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError(`could not send ${SECRET}`)));
    const refused = await cloud()
      .openKey("key-1")
      .catch((error: Error) => error);
    expect(refused).toMatchObject({ status: 502, code: "unreachable", message: "The Dan cloud could not be reached. Try again." });
  });
});

describe("the cloud's tools", () => {
  it("reads the rules and the tools with the admin's sign-in, and without the server's secret", async () => {
    const sent = network(({ body }) =>
      body.method === "initialize"
        ? said({ instructions: "The cloud's own rules." })
        : said({
            tools: [
              { name: "get_shop", title: "Get a shop", description: "One shop.", inputSchema: { type: "object" }, annotations: { readOnlyHint: true } },
              { name: "suspend_shop", inputSchema: { type: "object" }, annotations: { readOnlyHint: false } },
              { name: "says_nothing", inputSchema: { type: "object" } },
            ],
          }),
    );
    const { instructions, tools } = await cloud().start();
    expect(instructions).toBe("The cloud's own rules.");
    // A tool that does not say that it only reads counts as one that changes something.
    expect(tools.map(({ name, title, readsOnly }) => [name, title, readsOnly])).toEqual([
      ["get_shop", "Get a shop", true],
      ["suspend_shop", "suspend_shop", false],
      ["says_nothing", "says_nothing", false],
    ]);
    expect(sent.map(({ url }) => url)).toEqual([`${URL}/mcp`, `${URL}/mcp`]);
    for (const { headers } of sent) {
      expect(headers.get("authorization")).toBe(`Bearer ${SIGN_IN}`);
      expect(headers.has("x-admin-server-secret")).toBe(false);
      expect(headers.has("origin")).toBe(false);
    }
  });

  it("gives back a look-up, a refusal and a card", async () => {
    network(({ body }) => {
      const { name } = body.params as { name: string };
      if (name === "suspend_shop") return said({ content: [{ type: "text", text: "This waits." }], structuredContent: { needsConfirm: CARD }, isError: false });
      if (name === "get_shop") return said({ content: [{ type: "text", text: "No such shop. (shop_not_found)" }], isError: true });
      return said({ content: [{ type: "text", text: "{}" }], structuredContent: {}, isError: false });
    });
    await expect(cloud().call("overview", {})).resolves.toEqual({ text: "{}", isError: false });
    await expect(cloud().call("get_shop", { shop: "x" })).resolves.toEqual({ text: "No such shop. (shop_not_found)", isError: true });
    await expect(cloud().call("suspend_shop", { shop: "x" })).resolves.toEqual({ card: CARD });
  });

  it("tells a sign-in that has ended from any other refusal", async () => {
    network(() => ({ status: 401, body: { error: { code: "unauthorized", message: "Sign in again." } } }));
    await expect(cloud().call("overview", {})).rejects.toMatchObject({ status: 401, code: "unauthorized", message: "Sign in again." });
    network(() => ({ status: 429, body: { error: { code: "rate_limited", message: "Too many calls." } } }));
    await expect(cloud().call("overview", {})).rejects.toMatchObject({ status: 429, code: "rate_limited" });
    network(() => ({ body: { jsonrpc: "2.0", id: 1, error: { code: -32602, message: "Unknown tool: nothing" } } }));
    await expect(cloud().call("nothing", {})).rejects.toMatchObject({ status: 502, message: "Unknown tool: nothing" });
    network(() => ({ status: 502, body: "a page of the host" }));
    await expect(cloud().call("overview", {})).rejects.toMatchObject({ status: 502, code: "bad_answer" });
  });
});
