import { describe, expect, it, vi } from "vitest";
import { createNotices } from "./notices";

describe("what came of an action", () => {
  it("is one line, and the next takes its place", () => {
    const notices = createNotices();
    const heard = vi.fn();
    notices.subscribe(heard);
    notices.say("Emailed to mei@lotus.example.");
    const first = notices.read()!;
    expect(first).toMatchObject({ tone: "plain", stays: false });
    notices.say("The cloud could not do that.", { tone: "bad" });
    expect(notices.read()).toMatchObject({ text: "The cloud could not do that.", stays: true });
    expect(heard).toHaveBeenCalledTimes(2);
    // The time of the first one is up. It must not take the second away.
    notices.clear(first.id);
    expect(notices.read()?.tone).toBe("bad");
    notices.clear();
    expect(notices.read()).toBeNull();
  });

  it("says the same words again as a new line", () => {
    const notices = createNotices();
    notices.say("Copied.");
    const { id } = notices.read()!;
    notices.say("Copied.");
    expect(notices.read()!.id).not.toBe(id);
  });

  it("is shown in one place: the newest that asked for it", () => {
    const notices = createNotices();
    const [frame, inbox] = [Symbol("frame"), Symbol("inbox")];
    notices.claim(frame);
    const leave = notices.claim(inbox);
    expect(notices.holder()).toBe(inbox);
    leave();
    expect(notices.holder()).toBe(frame);
  });
});
