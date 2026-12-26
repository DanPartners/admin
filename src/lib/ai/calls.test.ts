import { afterEach, describe, expect, it, vi } from "vitest";
import { watchCalls } from "../api";
import { askStep, getModels, sayYes } from "./calls";
import { aChange } from "./stand-ins";
import type { ChatRequest } from "./chat";

const CHAT: ChatRequest = { keyId: "k1", model: "model-a", messages: [{ role: "user", text: "Hello", day: "2026-12-24" }] };

function answers(status: number, body: unknown) {
  const fetch = vi.fn<(path: string, init: RequestInit) => Promise<Response>>(async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

afterEach(() => vi.unstubAllGlobals());

describe("a step of a chat", () => {
  const ask = (chat = CHAT) => askStep("dadm_1", chat, new AbortController().signal);

  it("goes to this app's own server, with the sign-in in a header and never a cookie", async () => {
    const fetch = answers(200, { stop: "done" });
    await expect(ask()).resolves.toEqual({ stop: "done" });
    const [path, init] = fetch.mock.calls[0];
    expect(path).toBe("/api/ai/chat");
    expect(init).toMatchObject({ method: "POST", credentials: "omit", cache: "no-store", headers: { authorization: "Bearer dadm_1", "content-type": "application/json" } });
    expect(JSON.parse(String(init.body))).toEqual(CHAT);
  });

  it("fails with the server's own words and code", async () => {
    answers(503, { error: "Ask AI is not set up yet.", code: "admin_secret_missing" });
    await expect(ask()).rejects.toMatchObject({ code: "admin_secret_missing", message: "Ask AI is not set up yet.", status: 503 });
  });

  it("has words of its own where the host answers with a page", async () => {
    answers(504, "<html>Gateway timeout</html>");
    await expect(ask()).rejects.toMatchObject({ code: "provider_slow", status: 504 });
    answers(500, "<html>Oops</html>");
    await expect(ask()).rejects.toMatchObject({ code: "app", status: 500 });
  });

  it("says that nobody answered", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(ask()).rejects.toMatchObject({ code: "unreachable", status: null });
  });

  it("sends no chat that the host would refuse for its size", async () => {
    const fetch = answers(200, {});
    await expect(ask({ ...CHAT, messages: [{ role: "user", text: "字".repeat(1_400_000), day: "2026-12-24" }] })).rejects.toMatchObject({ code: "chat_too_long", status: 413 });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("ends the sign-in here when the cloud says that it is over, and at nothing else", async () => {
    const heard = vi.fn();
    const stop = watchCalls(heard);
    answers(401, { error: "Sign in again.", code: "unauthorized" });
    await expect(ask()).rejects.toMatchObject({ code: "unauthorized" });
    expect(heard).toHaveBeenCalledExactlyOnceWith({ token: "dadm_1", code: "unauthorized" });
    answers(502, { error: "The provider does not take this key.", code: "provider_key" });
    await expect(ask()).rejects.toMatchObject({ code: "provider_key" });
    expect(heard).toHaveBeenCalledTimes(1);
    stop();
  });
});

describe("a yes to a card", () => {
  const change = { call: aChange("w1", { problem: undefined }), seal: "seal-1" };

  it("sends the call and the card's seal, and no words of the model about it", async () => {
    const fetch = answers(200, { result: { id: "w1", name: "suspend_shop", text: "Suspended.", isError: false } });
    await expect(sayYes("dadm_1", change)).resolves.toMatchObject({ result: { isError: false } });
    expect(fetch.mock.calls[0][0]).toBe("/api/ai/confirm");
    expect(JSON.parse(String(fetch.mock.calls[0][1].body))).toEqual({ call: { id: "w1", name: "suspend_shop", args: { shop: "s1" } }, seal: "seal-1" });
  });

  it("says that nothing was changed when it was refused at the door", async () => {
    answers(400, { error: "This change could not be read.", code: "bad_change" });
    await expect(sayYes("dadm_1", change)).resolves.toEqual({ result: { id: "w1", name: "suspend_shop", isError: true, text: "This change could not be read. Nothing was changed." } });
  });

  it.each([
    ["the server failed", () => answers(502, { error: "The Dan cloud could not be reached.", code: "unreachable" })],
    ["nobody answered", () => vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")))],
  ])("never says that it was not done when %s", async (_what, happen) => {
    happen();
    const reply = await sayYes("dadm_1", change);
    expect(reply).toMatchObject({ result: { isError: true, isUnsure: true, text: expect.stringContaining("may or may not have happened") } });
  });
});

it("asks for the models of one key", async () => {
  const fetch = answers(200, { models: [{ id: "model-a", label: "Model A" }] });
  await expect(getModels("dadm_1", "k 1")).resolves.toEqual([{ id: "model-a", label: "Model A" }]);
  expect(fetch.mock.calls[0][0]).toBe("/api/ai/models?key=k%201");
});
