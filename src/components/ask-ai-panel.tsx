"use client";

import { History, LoaderCircle, Sparkles, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import type { ProviderKey } from "@/lib/api";
import { keyInUse, listOf, modelInUse, subjectNow } from "@/lib/ai/assistant";
import { isBusy } from "@/lib/ai/conversation";
import { ABOUT_PROVIDER, NOTICE, providerName } from "@/lib/ai/providers";
import { OPENERS, questionsFor } from "@/lib/ai/questions";
import { chatItems, HALTS, NEEDS_KEYS, type ChatItem } from "@/lib/ai/view";
import { PROVIDER_KEYS_PATH } from "@/lib/nav";
import { PROVIDER_KEYS } from "@/lib/questions";
import { useAskAi, useAskAiChat, useAskAiState } from "./ask-ai";
import { AskAiAnswer } from "./ask-ai-answer";
import { ChangeCard } from "./ask-ai-card";
import { Composer } from "./ask-ai-composer";
import { ChangeLine, LookupLine } from "./ask-ai-lines";
import { Bones } from "./card";
import { LoadError } from "./load-error";
import { ModelField } from "./model-field";
import { Button, buttonClass, SelectField } from "./ui";
import { useAnswer } from "./use-answer";

/** The chat, in the drawer beside a page or on its own page: which key and model, what was said, and where Dan writes. */
export function AskAiPanel({ onItsPage = false }: { onItsPage?: boolean }) {
  const { readModels } = useAskAi();
  const keys = useAnswer(PROVIDER_KEYS);
  const key = useAskAiState((state) => keyInUse(state, keys.data));
  const hasModel = useAskAiState((state) => modelInUse(state, keys.data) !== "");
  const hasChat = useAskAiChat().messages.length > 0;

  useEffect(() => {
    if (key) void readModels(key);
  }, [key, readModels]);

  return (
    // Named, and a part of its own: what is taken away while it has the focus gives it to this.
    <section className="ask" aria-label="Chat" data-testid="ask-panel">
      {!keys.data ? (
        keys.problem ? (
          <LoadError busy={keys.busy} onRetry={keys.reload}>
            The AI keys could not be read. {keys.problem}
          </LoadError>
        ) : (
          <Bones rows={3} />
        )
      ) : (
        <>
          {key ? <Picks key={key.id} keys={keys.data} inUse={key} /> : null}
          {key || hasChat ? <Log inUse={key} hasModel={hasModel} /> : null}
          {key ? <Composer hasModel={hasModel} onItsPage={onItsPage} /> : <NoKey />}
        </>
      )}
    </section>
  );
}

function NoKey() {
  return (
    <div className="ask-none" data-testid="ask-no-key">
      <p>Ask AI runs on a key of ours at an AI provider, and there is none yet.</p>
      <Link href={PROVIDER_KEYS_PATH} className={buttonClass("accent")}>
        Add a key
      </Link>
    </div>
  );
}

/** Both can change in the middle of a chat. */
function Picks({ keys, inUse }: { keys: ProviderKey[]; inUse: ProviderKey }) {
  const { pickKey, pickModel, readModels } = useAskAi();
  const model = useAskAiState((state) => modelInUse(state, keys));
  const list = useAskAiState((state) => state.models[listOf(inUse)]);
  return (
    <div className="ask-picks">
      <SelectField label="Key" hideLabel value={inUse.id} onChange={(event) => pickKey(event.target.value)} data-testid="ask-key">
        {keys.map(({ id, label, provider }) => (
          <option key={id} value={id}>
            {label} · {providerName(provider)}
          </option>
        ))}
      </SelectField>
      <ModelField label="Model" hideLabel list={list} value={model} none="Pick a model" onPick={pickModel} onAgain={() => void readModels(inUse)} />
    </div>
  );
}

function Log({ inUse, hasModel }: { inUse: ProviderKey | null; hasModel: boolean }) {
  const state = useAskAiChat();
  const items = chatItems(state);
  const log = useRef<HTMLDivElement>(null);
  useNewestInView(log, items, `${state.isThinking} ${state.halt} ${state.problem}`);
  return (
    <div ref={log} className="ask-log" role="log" aria-label="What was said" tabIndex={0} data-testid="ask-log">
      {items.length === 0 ? <Welcome inUse={inUse} hasModel={hasModel} /> : items.map((item) => <Item key={item.key} item={item} />)}
      {state.isThinking ? (
        <p className="ask-busy">
          <LoaderCircle size={14} aria-hidden />
          Working on it…
        </p>
      ) : null}
      <Standstill />
    </div>
  );
}

function Item({ item }: { item: ChatItem }) {
  switch (item.kind) {
    case "question":
      return (
        <p className="ask-question" data-testid="ask-question">
          <span className="sr-only">You: </span>
          {item.text}
        </p>
      );
    case "answer":
      return <AskAiAnswer text={item.text} />;
    case "lookup":
      return <LookupLine call={item.call} result={item.result} />;
    case "change":
      return <ChangeLine call={item.call} card={item.card} result={item.result} outcome={item.outcome} />;
    case "card":
      return <ChangeCard change={item.change} />;
  }
}

/** Before anything is asked: what it does, where the words go, and questions that are ready. */
function Welcome({ inUse, hasModel }: { inUse: ProviderKey | null; hasModel: boolean }) {
  const { chat, askReady } = useAskAi();
  const about = useAskAiState(subjectNow);
  const state = useAskAiChat();
  const canAsk = hasModel && !isBusy(state);
  const ready = about ? questionsFor(about) : [];
  return (
    <div className="ask-welcome">
      <p>Ask about shops, domains, menus or what was changed. Ask AI looks things up by itself. Whatever would change something waits for your yes.</p>
      <p className="meta">
        {NOTICE} {inUse ? ABOUT_PROVIDER[inUse.provider].also : null}
      </p>
      {hasModel ? null : <p>Pick a model above to start.</p>}
      <ul className="ask-ready" aria-label="Questions that are ready">
        {(ready.length > 0 ? ready : OPENERS).map((question) => (
          <li key={question.label}>
            <Button size="sm" aria-disabled={!canAsk || undefined} onClick={() => void askReady(question)} data-testid="ask-opener">
              <Sparkles size={16} aria-hidden />
              <span>{question.label}</span>
            </Button>
          </li>
        ))}
      </ul>
      {state.hasLast ? (
        <button type="button" className="link-button" onClick={() => chat.bringBack()} data-testid="ask-last-chat">
          <History size={16} aria-hidden />
          Back to the last chat
        </button>
      ) : null}
    </div>
  );
}

/** Why nothing moves, and what lets it go on. */
function Standstill() {
  const { chat, newChat } = useAskAi();
  const { problem, code, halt } = useAskAiChat();
  if (problem) {
    return (
      <div className="problem-line" role="alert" data-testid="ask-problem">
        <TriangleAlert size={18} aria-hidden />
        <p>
          {problem}
          {code && NEEDS_KEYS.includes(code) ? (
            <>
              {" "}
              <Link href={PROVIDER_KEYS_PATH} prefetch={false} className="inline-link">
                Open AI keys
              </Link>
            </>
          ) : null}
        </p>
        {code === "chat_too_long" ? (
          <Button size="sm" onClick={newChat}>
            New chat
          </Button>
        ) : (
          <Button size="sm" onClick={() => void chat.goOn()}>
            Try again
          </Button>
        )}
      </div>
    );
  }
  if (!halt) return null;
  const { words, goOn } = HALTS[halt];
  return (
    <div className="ask-halt" data-testid="ask-halt">
      <p>{words}</p>
      {goOn ? (
        <Button size="sm" onClick={() => void chat.goOn()}>
          {goOn}
        </Button>
      ) : null}
    </div>
  );
}

/** This near to its end counts as at the end. */
const NEAR = 24;
/** What is left over the first line of something new. */
const ABOVE = 16;

/**
 * Keeps the newest of the chat in view, unless Dan has scrolled up to read.
 * What Dan just asked, and a card that waits, come into view all the same. An
 * answer that is longer than the view is shown from its start.
 */
function useNewestInView(log: RefObject<HTMLElement | null>, items: readonly ChatItem[], foot: string) {
  const seen = useRef(0);
  const isAtEnd = useRef(true);
  const count = items.length;
  const newest = items.at(-1)?.kind;

  useLayoutEffect(() => {
    const box = log.current;
    if (!box) return;
    const before = seen.current;
    seen.current = count;
    // A new chat starts at the top, where it says what it is.
    if (count === 0) {
      isAtEnd.current = true;
      box.scrollTo({ top: 0 });
      return;
    }
    const hasMore = count > before;
    const mustSee = hasMore && (newest === "question" || newest === "card");
    if (!isAtEnd.current && !mustSee) return;
    const first = hasMore && before > 0 ? box.children[before] : null;
    const end = box.scrollHeight - box.clientHeight;
    box.scrollTo({ top: first instanceof HTMLElement ? Math.min(end, first.offsetTop - ABOVE) : end });
    isAtEnd.current = box.scrollTop >= end - NEAR;
  }, [log, count, newest, foot]);

  useEffect(() => {
    const box = log.current;
    if (!box) return;
    const look = () => {
      isAtEnd.current = box.scrollTop + box.clientHeight >= box.scrollHeight - NEAR;
    };
    // The keyboard opens, or the field grows: the end stays in view.
    const resized = new ResizeObserver(() => {
      if (seen.current > 0 && isAtEnd.current) box.scrollTo({ top: box.scrollHeight });
    });
    box.addEventListener("scroll", look, { passive: true });
    resized.observe(box);
    return () => {
      box.removeEventListener("scroll", look);
      resized.disconnect();
    };
  }, [log]);
}
