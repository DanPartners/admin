import { describe, expect, it, vi } from "vitest";
import { createActions, type Action, type Done, type Shown } from "./action";
import { AdminError } from "./api";

const LINK: Shown = { title: "Invite for mei@lotus.example", value: "https://online.example/join/abc", note: "Works once." };

/** The actions, with what they said and where they went, and answers that come when the test says so. */
function setUp() {
  const said: [string, boolean | undefined][] = [];
  const went: [string, boolean][] = [];
  const page = { at: "/inbox" };
  const act = vi.fn((run: (token: string) => Promise<Done>) => run("token-1"));
  const actions = createActions({ act, say: (text, { stays }) => said.push([text, stays]), where: () => page.at, go: (path, inPlace) => went.push([path, inPlace]) });
  return { actions, said, went, page, act };
}

/** An action that is done, or fails, when the test says so. */
function later(more: Partial<Action> = {}) {
  let finish!: (done: Done) => void;
  let fail!: (error: unknown) => void;
  const run = vi.fn(
    () =>
      new Promise<Done>((resolve, reject) => {
        finish = resolve;
        fail = reject;
      }),
  );
  const action: Action = { id: "suspend", title: "Suspend Lotus House?", body: null, confirm: "Suspend shop", run, ...more };
  return { action, run, finish: (done: Done = {}) => finish(done), fail: (error: unknown) => fail(error) };
}

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("a question before every action", () => {
  it("does nothing until Dan says yes, then says what was done and is gone", async () => {
    const { actions, said, act } = setUp();
    const one = later();
    actions.ask(one.action);
    expect(actions.read()).toMatchObject({ testId: "suspend", busy: false, shown: null });
    expect(act).not.toHaveBeenCalled();
    void actions.confirm();
    expect(actions.read()).toMatchObject({ busy: true });
    // A second press while it works does nothing.
    void actions.confirm();
    expect(one.run).toHaveBeenCalledTimes(1);
    expect(one.run).toHaveBeenCalledWith("token-1", "");
    one.finish({ say: "Lotus House is suspended." });
    await settled();
    expect(actions.read()).toBeNull();
    expect(said).toEqual([["Lotus House is suspended.", undefined]]);
  });

  it("stays with the cloud's own words when it was refused, and can be tried again", async () => {
    const { actions, said } = setUp();
    const one = later();
    actions.ask(one.action);
    void actions.confirm();
    one.fail(new AdminError("closed", "This shop is closed."));
    await settled();
    expect(actions.read()).toMatchObject({ busy: false, problem: "This shop is closed.", code: "closed", reasons: [] });
    void actions.confirm();
    one.fail(new AdminError("records_needed", "Its records are needed.", ["orders_kept"]));
    await settled();
    expect(actions.read()).toMatchObject({ problem: "Its records are needed.", code: "records_needed", reasons: ["orders_kept"] });
    expect(said).toEqual([]);
    void actions.confirm();
    expect(actions.read()).toMatchObject({ busy: true, problem: null });
  });

  it("asks for what has to be typed, says what is wrong, and starts empty the next time", async () => {
    const { actions } = setUp();
    const remove = later({ id: "remove-shop", field: { label: "Its address name", check: (typed) => (typed === "lotus-house" ? null : "Type lotus-house.") } });
    actions.ask(remove.action);
    void actions.confirm();
    expect(remove.run).not.toHaveBeenCalled();
    expect(actions.read()).toMatchObject({ wrong: "Type lotus-house.", busy: false });
    actions.type(" lotus-house ");
    expect(actions.read()).toMatchObject({ typed: " lotus-house ", wrong: null });
    // Dan keeps the shop: nothing of what was typed may be there the next time.
    actions.close();
    actions.ask(remove.action);
    expect(actions.read()).toMatchObject({ typed: "" });
    actions.type(" lotus-house ");
    void actions.confirm();
    expect(remove.run).toHaveBeenCalledWith("token-1", "lotus-house");
  });

  it("keeps a reason that was typed and not sent, until it is", async () => {
    const { actions } = setUp();
    const refuse = later({ id: "refuse-domain", field: { label: "Reason", keep: "refuse order.lotus.example", check: () => null } });
    actions.ask(refuse.action);
    actions.type("It belongs to another business.");
    actions.close();
    actions.ask(refuse.action);
    expect(actions.read()?.typed).toBe("It belongs to another business.");
    void actions.confirm();
    refuse.finish();
    await settled();
    actions.ask(refuse.action);
    expect(actions.read()?.typed).toBe("");
  });

  it("begins with what is known", () => {
    const { actions } = setUp();
    actions.ask(later({ field: { label: "Their email", start: "mei@lotus.example", check: () => null } }).action);
    expect(actions.read()?.typed).toBe("mei@lotus.example");
  });
});

describe("a link that is shown once", () => {
  it("stays on the screen, and asks once more before it is left without a copy", async () => {
    const { actions } = setUp();
    const one = later({ id: "invite" });
    actions.ask(one.action);
    void actions.confirm();
    one.finish({ show: LINK });
    await settled();
    expect(actions.read()).toMatchObject({ shown: LINK, busy: false, leaves: false });
    actions.close();
    expect(actions.read()).toMatchObject({ shown: LINK, leaves: true });
    // Escape once more means to stay.
    actions.close();
    expect(actions.read()).toMatchObject({ leaves: false });
    actions.took();
    actions.close();
    expect(actions.read()).toBeNull();
  });

  it("can be left all the same", () => {
    const { actions } = setUp();
    actions.show("make-ai-key", LINK);
    expect(actions.read()).toMatchObject({ testId: "make-ai-key", action: null });
    actions.close();
    actions.leave();
    expect(actions.read()).toBeNull();
  });

  it("comes before the page of what was made, which opens only from where it was made", () => {
    const { actions, went, page } = setUp();
    page.at = "/shops";
    actions.show("new-test-shop-link", LINK, "/shops/lotus-house");
    actions.close();
    actions.close();
    expect(went).toEqual([]);
    actions.took();
    actions.close();
    expect(went).toEqual([["/shops/lotus-house", false]]);

    actions.show("new-test-shop-link", LINK, "/shops/kam-fung");
    page.at = "/people";
    actions.leave();
    expect(went).toHaveLength(1);
  });

  it("asks nothing about a link that Dan only opens: another one is made in a moment", () => {
    const { actions } = setUp();
    actions.show("open-support", { ...LINK, open: "Open the dashboard" });
    actions.close();
    expect(actions.read()).toBeNull();
  });
});

describe("closed while it was being done", () => {
  it("ends quietly when there is nothing to show", async () => {
    const { actions, said } = setUp();
    const one = later();
    actions.ask(one.action);
    void actions.confirm();
    actions.close();
    expect(actions.read()).toBeNull();
    one.finish({ say: "Lotus House is suspended." });
    await settled();
    expect(actions.read()).toBeNull();
    expect(said).toHaveLength(1);
  });

  it("comes back with the link, or with what went wrong", async () => {
    const { actions } = setUp();
    const invite = later({ id: "invite" });
    actions.ask(invite.action);
    void actions.confirm();
    actions.close();
    invite.finish({ show: LINK });
    await settled();
    expect(actions.read()).toMatchObject({ testId: "invite", shown: LINK });
    actions.took();
    actions.close();

    const suspend = later();
    actions.ask(suspend.action);
    void actions.confirm();
    actions.close();
    suspend.fail(new AdminError("no_answer", "The Dan cloud did not answer in time."));
    await settled();
    expect(actions.read()).toMatchObject({ testId: "suspend", problem: "The Dan cloud did not answer in time." });
  });

  it("comes back when the same is asked again, and is not done twice", async () => {
    const { actions } = setUp();
    const one = later({ id: "invite", title: "Invite mei@lotus.example?" });
    const again = later({ id: "invite", title: "Invite mei@lotus.example?" });
    actions.ask(one.action);
    void actions.confirm();
    actions.close();
    actions.ask(again.action);
    expect(actions.read()).toMatchObject({ testId: "invite", busy: true });
    void actions.confirm();
    expect(again.run).not.toHaveBeenCalled();
    one.finish({ show: LINK });
    await settled();
    expect(actions.read()).toMatchObject({ shown: LINK });

    const other = later({ id: "invite", title: "Invite ho@kamfung.example?" });
    actions.took();
    actions.close();
    actions.ask(other.action);
    expect(actions.read()).toMatchObject({ busy: false, shown: null });
  });

  it("never takes the place of a question that Dan is reading: it comes after that one", async () => {
    const { actions } = setUp();
    const invite = later({ id: "invite" });
    actions.ask(invite.action);
    void actions.confirm();
    actions.close();
    actions.ask(later({ id: "refuse" }).action);
    invite.finish({ show: LINK });
    await settled();
    expect(actions.read()?.testId).toBe("refuse");
    actions.close();
    expect(actions.read()).toMatchObject({ testId: "invite", shown: LINK });
  });
});

describe("another page", () => {
  it("is opened after the action, but only from the page where it was asked", async () => {
    const { actions, went, page } = setUp();
    const one = later();
    actions.ask(one.action);
    void actions.confirm();
    one.finish({ go: "/shops" });
    await settled();
    expect(went).toEqual([["/shops", true]]);

    const two = later();
    actions.ask(two.action);
    void actions.confirm();
    actions.close();
    page.at = "/people";
    two.finish({ go: "/shops" });
    await settled();
    expect(went).toHaveLength(1);
  });

  it("takes an unanswered question away, and leaves a link and what is being done", async () => {
    const { actions } = setUp();
    actions.ask(later().action);
    actions.moved();
    expect(actions.read()).toBeNull();

    actions.show("invite", LINK);
    actions.moved();
    expect(actions.read()).toMatchObject({ shown: LINK });
    actions.leave();

    const one = later();
    actions.ask(one.action);
    void actions.confirm();
    actions.moved();
    expect(actions.read()).toBeNull();
    one.fail(new AdminError("closed", "This shop is closed."));
    await settled();
    expect(actions.read()).toMatchObject({ problem: "This shop is closed." });
  });
});
