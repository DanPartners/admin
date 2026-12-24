import { afterEach, describe, expect, it, vi } from "vitest";
import { createVersionMemory, watchVersion } from "./new-version";

const at = (build: string) => ({ build });

describe("which version is open, and which one is live (DAN-227)", () => {
  it("takes the first answer as the open one's own", () => {
    const memory = createVersionMemory();
    expect(memory.isBehind()).toBe(false);
    memory.hear(at("monday"));
    memory.hear(at("monday"));
    expect(memory.isBehind()).toBe(false);
  });

  it("is behind as soon as another one is live, and no longer once that one is taken back", () => {
    const memory = createVersionMemory();
    memory.hear(at("monday"));
    memory.hear(at("tuesday"));
    expect(memory.isBehind()).toBe(true);
    memory.hear(at("monday"));
    expect(memory.isBehind()).toBe(false);
  });

  it("learns nothing from an answer that names no build", () => {
    const memory = createVersionMemory();
    for (const answer of [null, undefined, "monday", {}, { build: 7 }, at("")]) memory.hear(answer);
    memory.hear(at("monday"));
    expect(memory.isBehind()).toBe(false);
    memory.hear(at(""));
    expect(memory.isBehind()).toBe(false);
  });

  it("tells the menu, until the menu is gone", () => {
    const memory = createVersionMemory();
    const changed = vi.fn();
    const stop = memory.subscribe(changed);
    memory.hear(at("monday"));
    memory.hear(at("tuesday"));
    expect(changed).toHaveBeenCalledTimes(2);
    stop();
    memory.hear(at("wednesday"));
    expect(changed).toHaveBeenCalledTimes(2);
  });
});

describe("when it asks", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("asks again soon until the first answer has come: that one is about the build that is open", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("window", globalThis);
    vi.stubGlobal("document", { visibilityState: "visible", addEventListener: () => {}, removeEventListener: () => {} });
    const asked = vi.fn(async () => Promise.reject<Response>(new TypeError("Failed to fetch")));
    vi.stubGlobal("fetch", asked);
    const stop = watchVersion();
    await vi.advanceTimersByTimeAsync(11_000);
    expect(asked).toHaveBeenCalledTimes(3);
    asked.mockImplementation(async () => Response.json(at("monday")));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(asked).toHaveBeenCalledTimes(4);
    stop();
  });
});
