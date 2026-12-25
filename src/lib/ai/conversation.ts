import { problemOf } from "../answers";
import type { Card, ChatMessage, ChatReply, ChatRequest, ChatStop, ConfirmReply, ConfirmRequest, ToolCall, ToolResult, UserMessage, Waiting } from "./chat";

/*
 * One chat with Ask AI (DAN-281). The server answers a step at a time. This
 * keeps the chat, hands the look-ups back by itself, and stops at every change
 * until Dan has answered its card. It lives in this tab's memory only.
 */

/** Steps in a row without a word from Dan. Then it asks whether to go on. */
export const MAX_STEPS = 12;

/** Why nothing moves, when it is neither an answer nor a fault. */
export type Halt = Exclude<ChatStop, "done" | "tools"> | "stopped" | "many-steps";

/** `isNew`: Dan said yes to its card, and the cloud said that it is another change by now. */
export type WaitingChange = Waiting & { isNew?: boolean };

export type ConversationState = {
  messages: ChatMessage[];
  /** What came of the last message's calls so far, while one of its changes still waits. */
  settled: ToolResult[];
  waiting: WaitingChange[];
  /** The cards that Dan has answered, each as Dan read it, by `callKey`. */
  answered: Record<string, Card>;
  /** The model is at work. */
  isThinking: boolean;
  /** The call whose card Dan confirmed, while it is being done. */
  changing: string | null;
  /** Why the last step failed, in words, and its code. */
  problem: string | null;
  code: string | null;
  halt: Halt | null;
  /** This chat is new, and the one before it can still be brought back. */
  hasLast: boolean;
};

export type Conversation = ReturnType<typeof createConversation>;

type Needs = {
  ask: (request: ChatRequest, signal: AbortSignal) => Promise<ChatReply>;
  /** Makes one change. It never fails (src/lib/ai/calls.ts). */
  sayYes: (request: ConfirmRequest) => Promise<ConfirmReply>;
  /** The key and the model in use now. They can change in the middle of a chat. */
  using: () => Pick<ChatRequest, "keyId" | "model">;
  /** The day in London: 2026-12-24. */
  today: () => string;
};

const EMPTY: ConversationState = { messages: [], settled: [], waiting: [], answered: {}, isThinking: false, changing: null, problem: null, code: null, halt: null, hasLast: false };

const DECLINED = "The admin turned this down. Nothing was changed.";
const PASSED_OVER = "The admin did not confirm this, and wrote something else instead. Nothing was changed.";

/** Names a call in a chat: a provider may use an id twice. */
export const callKey = (at: number, { id }: Pick<ToolCall, "id">): string => `${at}-${id}`;

export const isBusy = ({ isThinking, changing }: Pick<ConversationState, "isThinking" | "changing">): boolean => isThinking || changing !== null;

export function createConversation({ ask, sayYes, using, today }: Needs) {
  let state = EMPTY;
  let last: ConversationState | null = null;
  let asking = new AbortController();
  const listeners = new Set<() => void>();

  function set(change: Partial<ConversationState>) {
    state = { ...state, ...change };
    for (const listener of [...listeners]) listener();
  }

  /** Asks step after step until there is an answer, a card, or a reason to stop. */
  async function run(question?: UserMessage): Promise<void> {
    const mine = (asking = new AbortController());
    last = null;
    set({ messages: question ? [...state.messages, question] : state.messages, isThinking: true, problem: null, code: null, halt: null, hasLast: false });
    for (let step = 0; step < MAX_STEPS; step += 1) {
      let reply: ChatReply;
      try {
        reply = await ask({ ...using(), messages: state.messages }, mine.signal);
      } catch (error) {
        if (!mine.signal.aborted) set({ isThinking: false, ...problemOf(error) });
        return;
      }
      // Stopped, or a new chat meanwhile: this answer is nobody's any more.
      if (mine.signal.aborted) return;
      const { message, results, waiting, stop } = reply;
      // Without a word it is no message, so that asking again asks the same.
      if (stop === "empty") return set({ isThinking: false, halt: "empty" });
      set({ messages: [...state.messages, message] });
      if (stop !== "tools") return set({ isThinking: false, halt: stop === "done" ? null : stop });
      set({ settled: results, waiting });
      if (waiting.length > 0) return set({ isThinking: false });
      handBack();
    }
    set({ isThinking: false, halt: "many-steps" });
  }

  /** Gives the model everything that came of its calls, at once and in the order it asked. */
  function handBack() {
    const asked = state.messages.at(-1);
    const calls = asked?.role === "assistant" ? asked.calls : [];
    const results = calls.flatMap(({ id }) => state.settled.find((result) => result.id === id) ?? []);
    set({ messages: [...state.messages, { role: "tools", results }], settled: [], waiting: [] });
  }

  function settle({ call, card }: Waiting, result: ToolResult) {
    set({
      settled: [...state.settled, result],
      waiting: state.waiting.filter((one) => one.call.id !== call.id),
      answered: { ...state.answered, [callKey(state.messages.length - 1, call)]: card },
    });
  }

  const no = ({ call: { id, name } }: Waiting, text: string): ToolResult => ({ id, name, text, isError: true, isDeclined: true });

  async function goOnOnceAnswered() {
    if (state.waiting.length > 0) return;
    handBack();
    await run();
  }

  const waitingFor = (id: string) => (isBusy(state) ? undefined : state.waiting.find(({ call }) => call.id === id));

  return {
    read: (): ConversationState => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    /** A question from Dan. It is a no to every card that still waits. */
    async send(question: Pick<UserMessage, "text" | "label" | "about">): Promise<void> {
      if (isBusy(state)) return;
      for (const change of state.waiting) settle(change, no(change, PASSED_OVER));
      if (state.settled.length > 0) handBack();
      await run({ role: "user", day: today(), ...question });
    },

    async confirm(id: string): Promise<void> {
      const change = waitingFor(id);
      if (!change) return;
      set({ changing: id });
      const reply = await sayYes({ call: change.call, seal: change.card.seal });
      if ("card" in reply) {
        // It would do something else by now, so it did nothing. Dan reads the new card first.
        const again: WaitingChange = { call: change.call, card: reply.card, isNew: true };
        return set({ changing: null, waiting: state.waiting.map((one) => (one.call.id === id ? again : one)) });
      }
      set({ changing: null });
      settle(change, reply.result);
      await goOnOnceAnswered();
    },

    async decline(id: string): Promise<void> {
      const change = waitingFor(id);
      if (!change) return;
      settle(change, no(change, DECLINED));
      await goOnOnceAnswered();
    },

    /** Stops the model. A change that is on its way cannot be called back. */
    stop() {
      if (!state.isThinking) return;
      asking.abort();
      set({ isThinking: false, halt: "stopped" });
    },

    /** Tries the last step again, or lets the model carry on from where it stopped. */
    async goOn(): Promise<void> {
      if (isBusy(state) || state.waiting.length > 0 || state.messages.length === 0) return;
      const isAnswered = state.messages.at(-1)?.role === "assistant";
      await run(isAnswered ? { role: "user", day: today(), text: "Go on from where you stopped.", label: "Go on" } : undefined);
    },

    /** A new chat. The old one can be brought back until something is asked in this one. */
    restart() {
      if (state.changing) return;
      asking.abort();
      if (state.messages.length > 0) last = state.isThinking ? { ...state, isThinking: false, halt: "stopped" } : state;
      set({ ...EMPTY, hasLast: last !== null });
    },

    bringBack() {
      if (!last || state.messages.length > 0) return;
      const before = last;
      last = null;
      set(before);
    },
  };
}
