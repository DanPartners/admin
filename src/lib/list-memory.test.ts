import { describe, expect, it } from "vitest";

import { createListMemory, stepBefore, stepNow } from "./list-memory";

describe("how a list was left", () => {
  it("gives the last address of each list, or the list itself", () => {
    const memory = createListMemory();
    expect(memory.addressOf("/shops")).toBe("/shops");
    memory.left("/shops", "/shops?state=suspended");
    memory.left("/shops", "/shops?state=suspended&plan=pro");
    expect(memory.addressOf("/shops")).toBe("/shops?state=suspended&plan=pro");
    expect(memory.addressOf("/people")).toBe("/people");
  });

  it("knows the row that was opened last", () => {
    const memory = createListMemory();
    expect(memory.openedIn("/shops")).toBeNull();
    memory.open("/shops", "t1");
    memory.open("/shops", "t2");
    expect(memory.openedIn("/shops")).toBe("t2");
    expect(memory.openedIn("/people")).toBeNull();
  });

  it("says once that a Back link led to a list", () => {
    const memory = createListMemory();
    memory.goBackTo("/shops");
    expect(memory.cameBackTo("/shops")).toBe(true);
    expect(memory.cameBackTo("/shops")).toBe(false);
    // It led to another list, so this one starts at its top.
    memory.goBackTo("/people");
    expect(memory.cameBackTo("/shops")).toBe(false);
    expect(memory.cameBackTo("/people")).toBe(false);
  });

  it("gives what was typed back at the step it was typed in, and not to a list that is opened anew", () => {
    const memory = createListMemory();
    memory.left("/shops", "/shops", "lotus", "step 1");
    memory.left("/people", "/people", "may@", "step 3");
    expect(memory.wordsOf("/shops", "step 1")).toBe("lotus");
    expect(memory.wordsOf("/shops", "step 4")).toBe("");
    // The list that was opened anew does not take the words from the step before it.
    memory.left("/shops", "/shops", "", "step 4");
    expect(memory.wordsOf("/shops", "step 1")).toBe("lotus");
  });

  it("gives what was typed last back to a Back link, also in a browser that does not name its steps", () => {
    const memory = createListMemory();
    memory.left("/shops", "/shops", "lotus");
    expect(memory.wordsOf("/shops", null)).toBe("");
    memory.goBackTo("/shops");
    expect(memory.wordsOf("/shops", null)).toBe("lotus");
    // Asking does not use it up: the list still has to go to the row that was opened.
    expect(memory.cameBackTo("/shops")).toBe(true);
    expect(memory.wordsOf("/shops", null)).toBe("");
  });

  it("knows a step of the browser's history that a list stood at before", () => {
    const memory = createListMemory();
    memory.left("/shops", "/shops", "", "step 1");
    expect(memory.wasAt("step 1")).toBe(true);
    expect(memory.wasAt("step 2")).toBe(false);
    expect(memory.wasAt(null)).toBe(false);
  });

  it("forgets everything when Dan signs out", () => {
    const memory = createListMemory();
    memory.left("/people", "/people?show=invited", "may@", "step 1");
    memory.open("/people", "u1");
    memory.forget();
    expect(memory.addressOf("/people")).toBe("/people");
    expect(memory.openedIn("/people")).toBeNull();
    expect(memory.wordsOf("/people", "step 1")).toBe("");
  });
});

describe("the step before this one", () => {
  const steps = (index: number, ...urls: string[]) => ({
    currentEntry: { index },
    entries: () => urls.map((url) => ({ url })),
  });

  it("is the address one step back", () => {
    expect(stepBefore(steps(1, "https://x.test/shops", "https://x.test/shops/1"))).toBe("https://x.test/shops");
  });

  it("is not known on the first page, nor in a browser that does not say", () => {
    expect(stepBefore(steps(0, "https://x.test/shops/1"))).toBeNull();
    expect(stepBefore({ currentEntry: null, entries: () => [] })).toBeNull();
    expect(stepNow({ currentEntry: null, entries: () => [] })).toBeNull();
  });
});
