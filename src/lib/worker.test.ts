import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

const source = readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8");
const PAGE = "https://admin.example/shops?show=demo";

/** Runs public/sw.js with that network, and gives what it answers to a request: null when it leaves the request alone. */
function worker(network: () => Promise<Response>) {
  const listeners = new Map<string, (event: unknown) => void>();
  const fetched = vi.fn(network);
  runInNewContext(source, { self: { addEventListener: (type: string, run: (event: unknown) => void) => listeners.set(type, run) }, fetch: fetched, Response });
  async function ask(mode: string, url: string) {
    let answer: Promise<Response> | null = null;
    listeners.get("fetch")?.({
      request: { mode, url },
      respondWith: (response: Promise<Response>) => {
        answer = response;
      },
    });
    return answer as Response | null;
  }
  return { ask, fetched };
}

const noConnection = () => Promise.reject(new TypeError("Failed to fetch"));

describe("the worker of the installed app (DAN-227)", () => {
  it("leaves everything but a page alone, with or without a connection", async () => {
    const { ask, fetched } = worker(noConnection);
    for (const mode of ["cors", "same-origin", "no-cors"]) expect(await ask(mode, "https://cloud.example/graphql")).toBeNull();
    expect(fetched).not.toHaveBeenCalled();
  });

  it("shows a page as it was sent, also one that says something is wrong", async () => {
    const sent = new Response("broken", { status: 500 });
    expect(await worker(() => Promise.resolve(sent)).ask("navigate", PAGE)).toBe(sent);
  });

  it("without a connection shows its own page, which needs nothing outside it and leads back to the same address", async () => {
    const answer = (await worker(noConnection).ask("navigate", PAGE))!;
    expect([answer.status, answer.headers.get("content-type"), answer.headers.get("cache-control")]).toEqual([503, "text/html; charset=utf-8", "no-store"]);
    const page = await answer.text();
    expect(page).toContain("Dan admin could not be reached");
    expect(page).toContain('<a href="">Try again</a>');
    expect(page).not.toMatch(/<script|<link|<img|url\(|@import|src=/);
  });

  it("keeps nothing on the device", () => {
    const code = source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    expect(code).not.toMatch(/caches|indexedDB|localStorage|cookie/i);
  });
});
