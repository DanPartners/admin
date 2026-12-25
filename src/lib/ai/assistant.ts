import type { ProviderKey } from "../api";
import { problemOf } from "../answers";
import type { ModelChoice } from "./chat";
import { createConversation, isBusy, type Conversation } from "./conversation";
import type { ReadyQuestion } from "./questions";
import { isSame, type NamedSubject, type Subject } from "./subject";

/*
 * Ask AI as one signed-in admin has it (DAN-281): one chat, the key and the
 * model in use, what is open beside it, and whether the drawer is open. In this
 * tab's memory only, so it is gone with a reload or a sign-out.
 */

export type ModelList = { state: "loading" } | { state: "ready"; choices: ModelChoice[] } | { state: "failed"; problem: string };

export type AssistantState = {
  /** The drawer. The page `/ai` shows the same chat without it. */
  isOpen: boolean;
  /** The key picked in this visit. Null: the default one. */
  pickedKey: string | null;
  /** The model picked in this visit, by the key's id. */
  pickedModels: Record<string, string>;
  /** What each key can use, by `listOf`. */
  models: Record<string, ModelList>;
  /** What the page has open. */
  about: NamedSubject | null;
  /** What Dan took away from over the field. Nothing of it goes along. */
  dropped: Subject | null;
  /** A question that is ready to be pressed. Nothing has been sent yet. */
  offered: { question: ReadyQuestion; about: Subject | null } | null;
  /** What Dan is typing. It stays while the drawer is closed. */
  draft: string;
};

type Keys = ProviderKey[] | undefined;

/** The key in use. The list has the default one first. */
export function keyInUse({ pickedKey }: Pick<AssistantState, "pickedKey">, keys: Keys): ProviderKey | null {
  return keys?.find(({ id }) => id === pickedKey) ?? keys?.find(({ isDefault }) => isDefault) ?? keys?.[0] ?? null;
}

/** The model picked for the key in use, else the one it starts with. Empty: none yet. */
export function modelInUse(state: Pick<AssistantState, "pickedKey" | "pickedModels">, keys: Keys): string {
  const key = keyInUse(state, keys);
  return key ? (state.pickedModels[key.id] ?? key.defaultModel ?? "") : "";
}

/** Names a key's list of models. A key that was replaced may reach others, so it is asked for again. */
export const listOf = ({ id, replacedAt }: Pick<ProviderKey, "id" | "replacedAt">): string => `${id}/${replacedAt ?? ""}`;

/** What a question goes along with now. Null once Dan has taken it away. */
export const subjectNow = ({ about, dropped }: Pick<AssistantState, "about" | "dropped">): NamedSubject | null => (about && !isSame(about, dropped) ? about : null);

/** The question that was offered, where it belongs: beside what it is about, or on the page `/ai`, where nothing else is open. */
export function offeredNow({ about, offered }: Pick<AssistantState, "about" | "offered">, onItsPage: boolean): ReadyQuestion | null {
  return offered && (onItsPage || isSame(offered.about, about)) ? offered.question : null;
}

type Needs = Pick<Parameters<typeof createConversation>[0], "ask" | "sayYes" | "today"> & {
  /** Dan's keys as they were last read. */
  keys: () => Keys;
  /** Reads them, unless that was a moment ago. */
  readKeys: () => Promise<void>;
  models: (keyId: string) => Promise<ModelChoice[]>;
};

export type Assistant = {
  chat: Conversation;
  read(): AssistantState;
  subscribe(listener: () => void): () => void;
  open(): void;
  close(): void;
  /** Reads what a key can use: once, and again after a failure. */
  readModels(key: ProviderKey): Promise<void>;
  pickKey(id: string): void;
  pickModel(model: string): void;
  type(draft: string): void;
  /** Says what a page has open. What comes back takes it away again. */
  look(about: NamedSubject): () => void;
  /** Dan does not want to ask about what is open. */
  drop(): void;
  /** What Dan typed. */
  ask(text: string): Promise<void>;
  /** A question that was ready, in the chat that is there. */
  askReady(question: ReadyQuestion): Promise<void>;
  /** Opens Ask AI on a new chat that begins with this question. When it cannot begin yet, the question is offered. */
  begin(question: ReadyQuestion): Promise<void>;
  newChat(): void;
};

export function createAssistant({ keys, readKeys, models, ask, sayYes, today }: Needs): Assistant {
  let state: AssistantState = { isOpen: false, pickedKey: null, pickedModels: {}, models: {}, about: null, dropped: null, offered: null, draft: "" };
  const listeners = new Set<() => void>();

  function set(change: Partial<AssistantState>) {
    state = { ...state, ...change };
    for (const listener of [...listeners]) listener();
  }

  const using = () => ({ keyId: keyInUse(state, keys())?.id ?? "", model: modelInUse(state, keys()) });
  const chat = createConversation({ ask, sayYes, using, today });
  /** With a key and a model, and with nothing on its way. */
  const canAsk = () => using().model !== "" && !isBusy(chat.read());
  /** What goes along: never its name, which somebody typed. */
  function along(): { about?: Subject } {
    const now = subjectNow(state);
    return now ? { about: { kind: now.kind, id: now.id } } : {};
  }

  async function askReady({ text, label }: ReadyQuestion) {
    if (!canAsk()) return;
    set({ offered: null });
    await chat.send({ text, label, ...along() });
  }

  return {
    chat,
    read: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    open: () => set({ isOpen: true }),
    close: () => set({ isOpen: false }),

    async readModels(key) {
      const list = listOf(key);
      const known = state.models[list];
      if (known && known.state !== "failed") return;
      const put = (what: ModelList) => set({ models: { ...state.models, [list]: what } });
      put({ state: "loading" });
      try {
        put({ state: "ready", choices: await models(key.id) });
      } catch (error) {
        put({ state: "failed", problem: problemOf(error).problem });
      }
    },

    pickKey: (id) => set({ pickedKey: id }),
    pickModel(model) {
      const key = keyInUse(state, keys());
      if (key) set({ pickedModels: { ...state.pickedModels, [key.id]: model } });
    },
    type: (draft) => set({ draft }),

    look(about) {
      set({ about });
      return () => {
        // The next page may have said by now what it has open.
        if (state.about === about) set({ about: null });
      };
    },
    drop() {
      if (state.about) set({ dropped: state.about, offered: null });
    },

    async ask(text) {
      const words = text.trim();
      if (!words || !canAsk()) return;
      set({ offered: null, draft: "" });
      await chat.send({ text: words, ...along() });
    },
    askReady,

    async begin(question) {
      // Asking about something takes back that it was taken away.
      set({ isOpen: true, dropped: isSame(state.dropped, state.about) ? null : state.dropped, offered: { question, about: state.about } });
      await readKeys();
      // Taken away, or another question took its place, while the keys were read. A change that is on its way keeps the chat it is in.
      if (state.offered?.question !== question || !using().model || chat.read().changing) return;
      chat.restart();
      await askReady(question);
    },

    newChat() {
      if (chat.read().changing) return;
      set({ offered: null });
      chat.restart();
    },
  };
}
