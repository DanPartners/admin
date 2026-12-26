import { describe, expect, it, vi } from "vitest";
import { AdminError } from "../api";
import type { ChatReply, ChatRequest, ConfirmReply, ConfirmRequest } from "./chat";
import { createConversation, MAX_STEPS } from "./conversation";
import { aCall, aCard, aChange, aMessage, aResult, asksFor, looksUp, says } from "./stand-ins";

/** A chat whose server gives these answers, one after another. */
function chatWith(...replies: (ChatReply | Error)[]) {
  const ask = vi.fn<(request: ChatRequest, signal: AbortSignal) => Promise<ChatReply>>(async () => {
    const reply = replies.shift();
    if (!reply) throw new Error("No more answers");
    if (reply instanceof Error) throw reply;
    return reply;
  });
  const sayYes = vi.fn(async ({ call: { id, name } }: ConfirmRequest): Promise<ConfirmReply> => ({ result: { id, name, text: "Suspended.", isError: false } }));
  const using = vi.fn(() => ({ keyId: "k1", model: "model-a" }));
  const chat = createConversation({ ask, sayYes, using, today: () => "2026-12-24" });
  return { chat, ask, sayYes, using };
}

const roles = (request: ChatRequest) => request.messages.map(({ role }) => role);

describe("a chat with Ask AI", () => {
  it("asks once for a plain answer, with the key, the model and the day", async () => {
    const { chat, ask } = chatWith(says("Two."));
    await chat.send({ text: "How many shops?", about: { kind: "shop", id: "s1" } });
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ask.mock.calls[0][0]).toEqual({ keyId: "k1", model: "model-a", messages: [{ role: "user", day: "2026-12-24", text: "How many shops?", about: { kind: "shop", id: "s1" } }] });
    expect(chat.read()).toMatchObject({ isThinking: false, problem: null, halt: null });
    expect(chat.read().messages).toHaveLength(2);
  });

  it("hands look-ups back by itself, until there is an answer", async () => {
    const { chat, ask } = chatWith(looksUp("a"), looksUp("b"), says("Done."));
    await chat.send({ text: "Check it" });
    expect(ask).toHaveBeenCalledTimes(3);
    expect(roles(ask.mock.calls[2][0])).toEqual(["user", "assistant", "tools", "assistant", "tools"]);
    expect(chat.read().messages.at(-1)).toMatchObject({ role: "assistant", text: "Done." });
  });

  it("asks whether to go on after 12 steps without an answer, and goes on from there", async () => {
    const steps = Array.from({ length: MAX_STEPS }, (_, at) => looksUp(`c${at}`));
    const { chat, ask } = chatWith(...steps, says("Found it."));
    await chat.send({ text: "Look everywhere" });
    expect(ask).toHaveBeenCalledTimes(12);
    expect(chat.read()).toMatchObject({ isThinking: false, halt: "many-steps" });
    await chat.goOn();
    expect(ask).toHaveBeenCalledTimes(13);
    // Its look-ups are the last word, so nothing is put in Dan's mouth.
    expect(roles(ask.mock.calls[12][0]).at(-1)).toBe("tools");
    expect(chat.read().halt).toBeNull();
  });

  it("takes the key and the model that are in use at each step", async () => {
    const { chat, ask, using } = chatWith(looksUp("a"), says("Done."));
    using.mockReturnValueOnce({ keyId: "k1", model: "model-a" }).mockReturnValueOnce({ keyId: "k2", model: "model-b" });
    await chat.send({ text: "Check it" });
    expect(ask.mock.calls.map(([{ keyId, model }]) => [keyId, model])).toEqual([
      ["k1", "model-a"],
      ["k2", "model-b"],
    ]);
  });

  it("says why a step failed, keeps the chat, and tries the same step again", async () => {
    const { chat, ask } = chatWith(looksUp("a"), new AdminError("provider_busy", "The provider is busy."), says("Done."));
    await chat.send({ text: "Check it" });
    expect(chat.read()).toMatchObject({ isThinking: false, problem: "The provider is busy.", code: "provider_busy" });
    await chat.goOn();
    expect(ask.mock.calls[2][0].messages).toEqual(ask.mock.calls[1][0].messages);
    expect(chat.read()).toMatchObject({ problem: null, code: null, halt: null });
  });

  it("keeps an answer that was cut off, and asks for the rest of it", async () => {
    const { chat, ask } = chatWith(says("First half", { stop: "cut-off" }), says("and the rest."));
    await chat.send({ text: "Tell me all" });
    expect(chat.read().halt).toBe("cut-off");
    await chat.goOn();
    expect(ask.mock.calls[1][0].messages.at(-1)).toMatchObject({ role: "user", label: "Go on" });
  });

  it("says that the model refused", async () => {
    const { chat } = chatWith(says("", { stop: "refused" }));
    await chat.send({ text: "Something" });
    expect(chat.read()).toMatchObject({ halt: "refused", isThinking: false });
  });

  it("keeps no message that has nothing in it, so asking again asks the same", async () => {
    const { chat, ask } = chatWith(says("", { stop: "empty" }), says("Here."));
    await chat.send({ text: "Well?" });
    expect(chat.read().halt).toBe("empty");
    expect(chat.read().messages).toHaveLength(1);
    await chat.goOn();
    expect(ask.mock.calls[1][0]).toEqual(ask.mock.calls[0][0]);
  });

  it("stops at once, and drops the answer that comes later", async () => {
    let answer: (reply: ChatReply) => void = () => {};
    const { chat, ask } = chatWith();
    ask.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    const sending = chat.send({ text: "A long one" });
    expect(chat.read().isThinking).toBe(true);
    chat.stop();
    expect(ask.mock.calls[0][1].aborted).toBe(true);
    expect(chat.read()).toMatchObject({ isThinking: false, halt: "stopped" });
    answer(says("Too late"));
    await sending;
    expect(chat.read().messages).toHaveLength(1);
  });

  it("asks nothing more while it is at work", async () => {
    let answer: (reply: ChatReply) => void = () => {};
    const { chat, ask } = chatWith();
    ask.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    const sending = chat.send({ text: "One" });
    await chat.send({ text: "Two" });
    await chat.goOn();
    expect(ask).toHaveBeenCalledTimes(1);
    answer(says("One it is."));
    await sending;
  });
});

describe("a change", () => {
  it("waits, and is made only on a yes, with the seal of the card that was read", async () => {
    const { chat, ask, sayYes } = chatWith(asksFor("w1"), says("It is suspended."));
    await chat.send({ text: "Suspend it" });
    expect(chat.read()).toMatchObject({ isThinking: false, waiting: [{ card: { seal: "seal-w1" } }] });
    expect(sayYes).not.toHaveBeenCalled();
    expect(ask).toHaveBeenCalledTimes(1);

    await chat.confirm("w1");
    expect(sayYes).toHaveBeenCalledExactlyOnceWith({ call: aChange("w1"), seal: "seal-w1" });
    expect(ask.mock.calls[1][0].messages.at(-1)).toEqual({ role: "tools", results: [{ id: "w1", name: "suspend_shop", text: "Suspended.", isError: false }] });
    expect(chat.read().waiting).toEqual([]);
  });

  it("stays as the card Dan answered, on this screen only", async () => {
    const card = aCard({ about: [{ kind: "person", id: "2k9x", name: "someone@shop.example", detail: "" }] });
    const { chat, ask } = chatWith({ ...asksFor(), message: aMessage("", [aChange("w1"), aChange("w2")]), waiting: ["w1", "w2"].map((id) => ({ call: aChange(id), card })) }, says("Done."));
    await chat.send({ text: "Invite them" });
    await chat.confirm("w1");
    await chat.decline("w2");
    expect(chat.read().answered).toEqual({ "1-w1": card, "1-w2": card });
    // The emails on a card are whole, so nothing of it goes along with the chat.
    expect(JSON.stringify(ask.mock.calls)).not.toContain("someone@shop.example");
  });

  it("is not made on a no, and the model hears it", async () => {
    const { chat, ask, sayYes } = chatWith(asksFor("w1"), says("All right."));
    await chat.send({ text: "Suspend it" });
    await chat.decline("w1");
    expect(sayYes).not.toHaveBeenCalled();
    expect(ask.mock.calls[1][0].messages.at(-1)).toMatchObject({ role: "tools", results: [{ id: "w1", isError: true, isDeclined: true, text: expect.stringContaining("Nothing was changed") }] });
  });

  it("is not made when Dan writes something else instead", async () => {
    const { chat, ask, sayYes } = chatWith(asksFor("w1", "w2"), says("All right."));
    await chat.send({ text: "Suspend them" });
    await chat.send({ text: "No, wait" });
    expect(sayYes).not.toHaveBeenCalled();
    expect(roles(ask.mock.calls[1][0])).toEqual(["user", "assistant", "tools", "user"]);
    expect(ask.mock.calls[1][0].messages[2]).toMatchObject({ results: [{ id: "w1", isDeclined: true }, { id: "w2", isDeclined: true }] });
  });

  it("goes back only once every card is answered, in the order they were asked", async () => {
    const first = asksFor("w1", "w2");
    first.message.calls.unshift(aCall("r1"));
    first.results.push(aResult("r1"));
    const { chat, ask } = chatWith(first, says("Done."));
    await chat.send({ text: "Suspend both" });
    await chat.confirm("w2");
    expect(ask).toHaveBeenCalledTimes(1);
    expect(chat.read().waiting).toHaveLength(1);
    await chat.decline("w1");
    const back = ask.mock.calls[1][0].messages.at(-1);
    expect(back?.role === "tools" && back.results.map(({ id }) => id)).toEqual(["r1", "w1", "w2"]);
  });

  it("asks again with the new card when it would do something else by now", async () => {
    const { chat, ask, sayYes } = chatWith(asksFor("w1"), says("Done."));
    await chat.send({ text: "Suspend it" });
    sayYes.mockResolvedValueOnce({ card: aCard({ will: ["It is a demo by now."], seal: "seal-new" }) });
    await chat.confirm("w1");
    expect(chat.read()).toMatchObject({ changing: null, waiting: [{ isNew: true, card: { seal: "seal-new" } }] });
    expect(ask).toHaveBeenCalledTimes(1);
    await chat.confirm("w1");
    expect(sayYes.mock.calls[1][0].seal).toBe("seal-new");
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("is made once, however often Confirm is pressed, and nothing else can be asked meanwhile", async () => {
    let done: (reply: ConfirmReply) => void = () => {};
    const { chat, ask, sayYes } = chatWith(asksFor("w1"), says("Done."));
    await chat.send({ text: "Suspend it" });
    sayYes.mockImplementationOnce(() => new Promise((resolve) => (done = resolve)));
    const confirming = chat.confirm("w1");
    expect(chat.read().changing).toBe("w1");
    await chat.confirm("w1");
    await chat.decline("w1");
    await chat.send({ text: "And now?" });
    chat.restart();
    chat.stop();
    expect(sayYes).toHaveBeenCalledTimes(1);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(chat.read().changing).toBe("w1");
    done({ result: aResult("w1", { name: "suspend_shop" }) });
    await confirming;
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("does nothing for a card that is not there", async () => {
    const { chat, sayYes } = chatWith(says("Hello."));
    await chat.send({ text: "Hello" });
    await chat.confirm("w9");
    expect(sayYes).not.toHaveBeenCalled();
  });
});

describe("a new chat", () => {
  it("keeps the last one until something is asked in the new one", async () => {
    const { chat } = chatWith(says("One."), says("Two."));
    await chat.send({ text: "First" });
    const before = chat.read().messages;
    chat.restart();
    expect(chat.read()).toMatchObject({ messages: [], hasLast: true });
    chat.bringBack();
    expect(chat.read()).toMatchObject({ messages: before, hasLast: false });

    chat.restart();
    chat.restart();
    expect(chat.read().hasLast).toBe(true);
    await chat.send({ text: "Second" });
    expect(chat.read().hasLast).toBe(false);
    chat.bringBack();
    expect(chat.read().messages[0]).toMatchObject({ text: "Second" });
  });

  it("brings back one that was at work as stopped", async () => {
    const { chat, ask } = chatWith();
    ask.mockImplementationOnce(() => new Promise(() => {}));
    void chat.send({ text: "A long one" });
    chat.restart();
    chat.bringBack();
    expect(chat.read()).toMatchObject({ isThinking: false, halt: "stopped", messages: [{ text: "A long one" }] });
  });

  it("brings back a card that was waiting, still unanswered", async () => {
    const { chat, sayYes } = chatWith(asksFor("w1"), says("Done."));
    await chat.send({ text: "Suspend it" });
    chat.restart();
    await chat.confirm("w1");
    expect(sayYes).not.toHaveBeenCalled();
    chat.bringBack();
    await chat.confirm("w1");
    expect(sayYes).toHaveBeenCalledTimes(1);
  });
});

it("tells whoever listens, until they stop listening", async () => {
  const { chat } = chatWith(says("One."), says("Two."));
  const heard = vi.fn();
  const stop = chat.subscribe(heard);
  await chat.send({ text: "First" });
  expect(heard).toHaveBeenCalled();
  heard.mockClear();
  stop();
  await chat.send({ text: "Second" });
  expect(heard).not.toHaveBeenCalled();
});

it("never gives the server a message of the model that it did not make", async () => {
  const { chat, ask } = chatWith({ ...says("Hi"), message: { ...aMessage("Hi"), raw: { content: "signed" } } }, says("Again."));
  await chat.send({ text: "Hello" });
  await chat.send({ text: "And?" });
  expect(ask.mock.calls[1][0].messages[1]).toMatchObject({ raw: { content: "signed" }, made: { keyId: "k1" } });
});
