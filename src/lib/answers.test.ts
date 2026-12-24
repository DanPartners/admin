import { describe, expect, it, vi } from "vitest";
import { createAnswers, FRESH_MS, type Question } from "./answers";
import { AdminError } from "./api";

/** A cloud that answers when it is told to. */
function cloud(key = "shops") {
  const asks: { answer: (data: string) => Promise<void>; refuse: (error: Error) => Promise<void> }[] = [];
  const settled = () => new Promise<void>((done) => setTimeout(done));
  const question: Question<string> = {
    key,
    ask: vi.fn(
      () =>
        new Promise<string>((resolve, reject) => {
          asks.push({ answer: (data) => (resolve(data), settled()), refuse: (error) => (reject(error), settled()) });
        }),
    ),
  };
  return { question, asks };
}

function clock(start = 1_000_000) {
  let time = start;
  return { now: () => time, pass: (ms: number) => (time += ms) };
}

const DOWN = new AdminError("unreachable", "The Dan cloud could not be reached.");

describe("one memory of the cloud's answers", () => {
  it("asks once for two parts of a page, with the sign-in, and tells both", async () => {
    const { question, asks } = cloud();
    const answers = createAnswers("token-1");
    const [menu, page] = [vi.fn(), vi.fn()];
    answers.subscribe(question, menu);
    answers.subscribe(question, page);
    expect(question.ask).toHaveBeenCalledTimes(1);
    expect(question.ask).toHaveBeenCalledWith("token-1");
    expect(answers.read(question)).toMatchObject({ data: undefined, busy: true });
    menu.mockClear();
    page.mockClear();
    await asks[0].answer("two shops");
    expect(answers.read(question)).toMatchObject({ data: "two shops", busy: false, problem: null });
    expect([menu, page].map((heard) => heard.mock.calls.length)).toEqual([1, 1]);
  });

  it("gives the same object until something changes, as React needs", async () => {
    const { question, asks } = cloud();
    const answers = createAnswers("t");
    expect(answers.read(question)).toBe(answers.read({ key: "other", ask: question.ask }));
    answers.subscribe(question, () => {});
    await asks[0].answer("one");
    expect(answers.read(question)).toBe(answers.read(question));
  });

  it("does not ask again for a moment, and asks after that", async () => {
    const { question, asks } = cloud();
    const time = clock();
    const answers = createAnswers("t", time.now);
    const leave = answers.subscribe(question, () => {});
    await asks[0].answer("one");
    leave();
    time.pass(FRESH_MS - 1);
    answers.subscribe(question, () => {})();
    expect(asks).toHaveLength(1);
    time.pass(1);
    answers.subscribe(question, () => {});
    expect(asks).toHaveLength(2);
    // What was read stays on the screen meanwhile.
    expect(answers.read(question)).toMatchObject({ data: "one", busy: true });
  });

  it("keeps what was read when a later ask fails, and says why", async () => {
    const { question, asks } = cloud();
    const time = clock();
    const answers = createAnswers("t", time.now);
    answers.subscribe(question, () => {});
    await asks[0].answer("one");
    time.pass(60_000);
    void answers.ask(question);
    await asks[1].refuse(DOWN);
    expect(answers.read(question)).toEqual({ data: "one", readAt: 1_000_000, problem: DOWN.message, code: "unreachable", busy: false, old: false });
    void answers.ask(question);
    await asks[2].answer("two");
    expect(answers.read(question)).toMatchObject({ data: "two", problem: null, code: null });
  });

  it("asks at once for what could not be read before", async () => {
    const { question, asks } = cloud();
    const answers = createAnswers("t");
    const leave = answers.subscribe(question, () => {});
    await asks[0].refuse(DOWN);
    leave();
    answers.subscribe(question, () => {});
    expect(asks).toHaveLength(2);
  });

  it("asks again after an action, also what was being asked already, and never shows the older answer last", async () => {
    const { question, asks } = cloud();
    const answers = createAnswers("t");
    answers.subscribe(question, () => {});
    void answers.changed();
    expect(asks).toHaveLength(2);
    await asks[1].answer("after");
    await asks[0].answer("before");
    expect(answers.read(question)).toMatchObject({ data: "after", busy: false, old: false });
  });

  it("marks an answer from before the action as old until the new one is there", async () => {
    const { question, asks } = cloud();
    const answers = createAnswers("t");
    answers.subscribe(question, () => {});
    await asks[0].answer("one");
    void answers.changed();
    void answers.changed();
    expect(answers.read(question)).toMatchObject({ data: "one", old: true, busy: true });
    await asks[1].answer("between");
    expect(answers.read(question)).toMatchObject({ data: "between", old: true, busy: true });
    await asks[2].answer("two");
    expect(answers.read(question)).toMatchObject({ data: "two", old: false, busy: false });
  });

  it("asks only for what is on the screen, and for the rest once a page needs it", async () => {
    const [seen, left] = [cloud("seen"), cloud("left")];
    const answers = createAnswers("t");
    answers.subscribe(seen.question, () => {});
    const leave = answers.subscribe(left.question, () => {});
    await seen.asks[0].answer("one");
    await left.asks[0].answer("one");
    leave();
    void answers.changed();
    expect([seen.asks.length, left.asks.length]).toEqual([2, 1]);
    expect(answers.read(left.question)).toMatchObject({ data: "one", old: true });
    // Read a moment ago, and asked for all the same: it may no longer be so.
    answers.subscribe(left.question, () => {});
    expect(left.asks).toHaveLength(2);
  });

  it("looks again only at what is older than asked for", async () => {
    const { question, asks } = cloud();
    const time = clock();
    const answers = createAnswers("t", time.now);
    answers.subscribe(question, () => {});
    await asks[0].answer("one");
    time.pass(59_000);
    void answers.refresh(60_000);
    expect(asks).toHaveLength(1);
    void answers.refresh();
    expect(asks).toHaveLength(2);
  });

  it("has words for a fault of the app itself", async () => {
    const { question, asks } = cloud();
    const answers = createAnswers("t");
    answers.subscribe(question, () => {});
    await asks[0].refuse(new TypeError("x is undefined"));
    expect(answers.read(question)).toMatchObject({ code: "app" });
    expect(answers.read(question).problem).not.toContain("undefined");
  });
});
