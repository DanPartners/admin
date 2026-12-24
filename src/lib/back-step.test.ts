import { describe, expect, it, vi } from "vitest";

import { createBackStep } from "./back-step";

/** A browser with one page open, and what was asked of its history. */
function browser() {
  const asked: string[] = [];
  /** The addresses in its history, the open one last. */
  const steps = ["/shops"];
  const jobs: (() => void)[] = [];
  const timers: (() => void)[] = [];
  let href = "/shops";
  const step = createBackStep(
    {
      push: () => {
        asked.push("push");
        steps.push(href);
      },
      back: () => asked.push("back"),
      href: () => href,
      show: (path, sameStep) => {
        if (sameStep) steps.pop();
        steps.push(path);
        href = path;
      },
    },
    (run) => jobs.push(run),
    (run) => timers.push(run),
  );
  return {
    asked,
    step,
    steps,
    goTo: (next: string) => {
      href = next;
    },
    /** Someone pressed Back. */
    goBack: () => {
      steps.pop();
      href = steps.at(-1) ?? "";
      step.moved();
    },
    /** What the browser does once the click is over. */
    settle: () => {
      while (jobs.length > 0) jobs.shift()?.();
    },
    /** Some time goes by. */
    wait: () => {
      while (timers.length > 0) timers.shift()?.();
    },
  };
}

describe("Back while something covers the page", () => {
  it("adds one step while something is open, and takes it back after", () => {
    const { asked, step, settle } = browser();
    const gone = step.cover(() => {});
    settle();
    expect(asked).toEqual(["push"]);
    gone();
    settle();
    expect(asked).toEqual(["push", "back"]);
  });

  it("closes what is open, and stays on the page", () => {
    const { asked, step, settle } = browser();
    const close = vi.fn(() => gone());
    const gone = step.cover(close);
    settle();
    step.moved();
    settle();
    expect(close).toHaveBeenCalledTimes(1);
    // The browser already went back. Asking again would leave the page.
    expect(asked).toEqual(["push"]);
  });

  it("does not answer to the step it takes back itself", () => {
    const { step, settle } = browser();
    const close = vi.fn();
    const gone = step.cover(() => {});
    settle();
    gone();
    settle();
    step.cover(close);
    step.moved();
    expect(close).not.toHaveBeenCalled();
  });

  it("keeps one step when a menu makes way for a question", () => {
    const { asked, step, settle } = browser();
    const menuGone = step.cover(() => {});
    settle();
    menuGone();
    step.cover(() => {});
    settle();
    expect(asked).toEqual(["push"]);
  });

  it("closes the one on top first", () => {
    const { asked, step, settle } = browser();
    const under = vi.fn();
    const over = vi.fn(() => overGone());
    step.cover(under);
    const overGone = step.cover(over);
    settle();
    step.moved();
    settle();
    expect(over).toHaveBeenCalledTimes(1);
    expect(under).not.toHaveBeenCalled();
    // The one under it is still open, so it gets a step of its own.
    expect(asked).toEqual(["push", "push"]);
  });

  it("gives the step to the page a link goes to", () => {
    const { asked, step, settle, goTo } = browser();
    const gone = step.cover(() => {});
    settle();
    expect(step.follow()).toBe(true);
    gone();
    goTo("/people");
    settle();
    expect(asked).toEqual(["push"]);
    expect(step.follow()).toBe(false);
  });

  it("leaves the step alone when the page changed the address meanwhile", () => {
    const { asked, step, settle, goTo } = browser();
    const gone = step.cover(() => {});
    settle();
    goTo("/shops?state=suspended");
    gone();
    settle();
    expect(asked).toEqual(["push"]);
  });

  it("makes one step of all the filters chosen in a sheet", () => {
    const { asked, step, steps, settle } = browser();
    const gone = step.cover(() => {});
    settle();
    step.show("/shops?state=suspended");
    step.show("/shops?state=suspended&plan=pro");
    gone();
    settle();
    // No step is taken back: it holds what was chosen, and Back undoes it.
    expect(asked).toEqual(["push"]);
    expect(steps).toEqual(["/shops", "/shops?state=suspended&plan=pro"]);
  });

  it("keeps what was chosen in a sheet when Back closes it", () => {
    const { step, steps, settle, goBack } = browser();
    const close = vi.fn(() => gone());
    const gone = step.cover(close);
    settle();
    step.show("/shops?state=suspended");
    goBack();
    settle();
    expect(close).toHaveBeenCalledTimes(1);
    expect(steps).toEqual(["/shops", "/shops?state=suspended"]);
  });

  it("does not bring a choice back later, once its sheet is gone", () => {
    const { step, steps, settle, goBack } = browser();
    const gone = step.cover(() => {});
    settle();
    step.show("/shops?state=suspended");
    gone();
    settle();
    const again = step.cover(() => again());
    settle();
    goBack();
    settle();
    expect(steps).toEqual(["/shops", "/shops?state=suspended"]);
  });

  it("gives filters chosen on the page itself a step each, or the same one", () => {
    const { step, steps } = browser();
    step.show("/shops?q=t");
    step.show("/shops?q=tea", true);
    step.show("/shops?q=tea&state=suspended");
    expect(steps).toEqual(["/shops", "/shops?q=tea", "/shops?q=tea&state=suspended"]);
  });

  it("waits with an address until the browser has taken the step back", () => {
    const { step, steps, settle, goBack, wait } = browser();
    const gone = step.cover(() => {});
    settle();
    gone();
    settle();
    // A quick save, for example: the browser is still on its way.
    step.show("/inbox?id=2", true);
    expect(steps).toEqual(["/shops", "/shops"]);
    goBack();
    // Next.js hears of the step after us. What is asked for before that, it drops.
    step.show("/inbox?id=3", true);
    expect(steps).toEqual(["/shops"]);
    wait();
    expect(steps).toEqual(["/inbox?id=3"]);
  });

  it("does not wait for ever, and shows it once", () => {
    const { step, steps, settle, wait, goBack } = browser();
    const gone = step.cover(() => {});
    settle();
    gone();
    settle();
    step.show("/inbox");
    wait();
    expect(steps).toEqual(["/shops", "/shops", "/inbox"]);
    goBack();
    expect(steps).toEqual(["/shops", "/shops"]);
  });

  it("waits with a page that comes in the place of this one until the step is taken back", () => {
    const { step, steps, settle, goBack, wait } = browser();
    const opened: string[] = [];
    step.after(() => opened.push("at once"));
    const gone = step.cover(() => {});
    settle();
    step.after(() => opened.push(`from ${steps.length} step`));
    gone();
    settle();
    expect(opened).toEqual(["at once"]);
    goBack();
    expect(opened).toEqual(["at once"]);
    wait();
    expect(opened).toEqual(["at once", "from 1 step"]);
    wait();
    expect(opened).toHaveLength(2);
  });

  it("does not wait for a step that is the page's own by now", () => {
    const { step, settle, goTo } = browser();
    const opened = vi.fn();
    const gone = step.cover(() => {});
    settle();
    goTo("/shops?state=suspended");
    step.after(opened);
    gone();
    settle();
    expect(opened).toHaveBeenCalledTimes(1);
  });

  it("has nothing to do when nothing is open", () => {
    const { asked, step, settle } = browser();
    step.moved();
    settle();
    expect(asked).toEqual([]);
    expect(step.follow()).toBe(false);
  });
});
