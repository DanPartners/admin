"use client";

import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { createAssistant, type Assistant, type AssistantState } from "@/lib/ai/assistant";
import { askStep, getModels, sayYes } from "@/lib/ai/calls";
import type { ConversationState } from "@/lib/ai/conversation";
import { isSubject, type NamedSubject } from "@/lib/ai/subject";
import { FRESH_MS } from "@/lib/answers";
import { londonDay } from "@/lib/format";
import { PROVIDER_KEYS } from "@/lib/questions";
import { useAdmin } from "./admin-context";

const AskAiContext = createContext<Assistant | null>(null);

/** Ask AI, once for each sign-in (DAN-281): one chat beside every page. It is gone with a reload or a sign-out. */
export function AskAiProvider({ children }: { children: ReactNode }) {
  const { token, answers, act } = useAdmin();
  const [assistant] = useState(() =>
    createAssistant({
      keys: () => answers.read(PROVIDER_KEYS).data,
      readKeys: () => answers.ask(PROVIDER_KEYS, FRESH_MS),
      models: (keyId) => getModels(token, keyId),
      ask: (request, signal) => askStep(token, request, signal),
      // Like everything else that Dan does: the page beside the chat is read again, and a form in it keeps what was typed.
      sayYes: (request) => act((mine) => sayYes(mine, request)),
      today: () => londonDay(Date.now()),
    }),
  );
  useEffect(() => () => assistant.chat.stop(), [assistant]);
  return <AskAiContext value={assistant}>{children}</AskAiContext>;
}

export function useAskAi(): Assistant {
  const assistant = useContext(AskAiContext);
  if (!assistant) throw new Error("useAskAi outside the admin shell");
  return assistant;
}

/** One thing of its state, so that a letter typed in the chat draws only the field again. */
export function useAskAiState<T>(pick: (state: AssistantState) => T): T {
  const { subscribe, read } = useAskAi();
  const now = () => pick(read());
  return useSyncExternalStore(subscribe, now, now);
}

export function useAskAiChat(): ConversationState {
  const { chat } = useAskAi();
  return useSyncExternalStore(chat.subscribe, chat.read, chat.read);
}

/**
 * For a page, or what is open in it, that something can be asked about. While
 * it is there its id goes along with a question. Its name is for the chat's own
 * screen and is never sent.
 */
export function useAskAbout(about: NamedSubject | null) {
  const { look } = useAskAi();
  const { kind, id, name, isDemo } = about ?? {};
  useEffect(() => {
    // The app's own server refuses a question about anything else.
    if (!kind || !id || !name || !isSubject({ kind, id })) return;
    return look({ kind, id, name, isDemo });
  }, [look, kind, id, name, isDemo]);
}
