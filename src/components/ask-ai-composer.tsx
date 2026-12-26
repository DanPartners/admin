"use client";

import { ArrowUp, Sparkles, Square, X } from "lucide-react";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { offeredNow, subjectNow } from "@/lib/ai/assistant";
import { isBusy } from "@/lib/ai/conversation";
import type { SubjectKind } from "@/lib/ai/subject";
import { dropSecondPress } from "@/lib/double-press";
import { MOUSE } from "@/lib/frame";
import { useAskAi, useAskAiChat, useAskAiState } from "./ask-ai";
import { Button } from "./ui";

const WHAT: Record<SubjectKind, string> = { shop: "this shop", person: "this person", domain: "this domain" };

/** As many lines as this are seen at once. More of them scroll. */
const LINES = 8;

/** Enter also ends a word that is being typed in Chinese. Safari says so only by the key's old number. */
const isTypingAWord = ({ nativeEvent, keyCode }: KeyboardEvent) => nativeEvent.isComposing || keyCode === 229;

/** Where Dan writes, and over it what goes along with the question. */
export function Composer({ hasModel, onItsPage }: { hasModel: boolean; onItsPage: boolean }) {
  const { chat, ask, askReady, drop, type } = useAskAi();
  const draft = useAskAiState((state) => state.draft);
  const about = useAskAiState(subjectNow);
  const offered = useAskAiState((state) => offeredNow(state, onItsPage));
  const state = useAskAiChat();
  const field = useRef<HTMLTextAreaElement>(null);
  const isNew = state.messages.length === 0;
  const canAsk = hasModel && !isBusy(state);
  const canSend = canAsk && draft.trim() !== "";

  // A new chat begins with a question. Under a finger the keyboard would cover half of what is here, so there it waits for a press.
  useEffect(() => {
    if (!isNew || !window.matchMedia(MOUSE).matches) return;
    const holder = document.activeElement;
    if (holder === document.body || holder?.classList.contains("ask-drawer")) field.current?.focus({ preventScroll: true });
  }, [isNew]);

  return (
    <div className="ask-foot">
      {offered ? (
        <Button size="sm" className="ask-offer" aria-disabled={!canAsk || undefined} onClick={() => void askReady(offered)} data-testid="ask-offered">
          <Sparkles size={16} aria-hidden />
          <span>{offered.label}</span>
        </Button>
      ) : null}
      {about ? (
        <p className="ask-about-line" data-testid="ask-about">
          <span>
            About {WHAT[about.kind]}: <strong>{about.name}</strong>
          </span>
          <button
            type="button"
            className="round"
            aria-label={`Do not ask about ${about.name}`}
            onClick={() => {
              drop();
              field.current?.focus({ preventScroll: true });
            }}
          >
            <X size={16} aria-hidden />
          </button>
        </p>
      ) : null}
      <form
        className="ask-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (canSend) void ask(draft);
        }}
      >
        <textarea
          ref={field}
          rows={Math.min(LINES, draft.split("\n").length)}
          aria-label="Your question"
          placeholder={hasModel ? "Ask a question" : "Pick a model first"}
          enterKeyHint="send"
          value={draft}
          onChange={(event) => type(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.shiftKey || isTypingAWord(event)) return;
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }}
          data-focus-next
          data-testid="ask-field"
        />
        {/* Two buttons that take each other's place: the second press of a double click on one is not for the other. */}
        {state.isThinking ? (
          <button
            key="stop"
            type="button"
            className="ask-send"
            aria-label="Stop"
            onClick={(event) => {
              dropSecondPress(event.timeStamp);
              chat.stop();
              field.current?.focus({ preventScroll: true });
            }}
            data-testid="ask-stop"
          >
            <Square size={14} fill="currentColor" aria-hidden />
          </button>
        ) : (
          <button key="send" type="submit" className="ask-send" aria-label="Send" aria-disabled={!canSend || undefined} onClick={(event) => dropSecondPress(event.timeStamp)} data-testid="ask-send">
            <ArrowUp size={18} aria-hidden />
          </button>
        )}
      </form>
    </div>
  );
}
