import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createOpening } from "./opening";

describe("a page that is on its way", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("is said only once it takes longer than a moment, until it is there", () => {
    const opening = createOpening();
    const changed = vi.fn();
    opening.subscribe(changed);
    opening.began();
    vi.advanceTimersByTime(100);
    opening.done();
    vi.advanceTimersByTime(1_000);
    expect(changed).not.toHaveBeenCalled();

    opening.began();
    vi.advanceTimersByTime(200);
    expect(opening.read()).toBe(true);
    opening.done();
    opening.done();
    expect(opening.read()).toBe(false);
    expect(changed).toHaveBeenCalledTimes(2);
  });
});
