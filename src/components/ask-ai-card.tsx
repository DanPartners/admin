"use client";

import { useEffect, useId, type MouseEvent } from "react";
import type { WaitingChange } from "@/lib/ai/conversation";
import { sent } from "@/lib/ai/view";
import { dropHastyPress, dropSecondPress } from "@/lib/double-press";
import { useAskAi, useAskAiChat } from "./ask-ai";
import { AboutLines, Facts } from "./ask-ai-lines";
import { Button } from "./ui";

/** A card that has just changed under Dan's finger has to be read before its yes counts. */
const HASTY_MS = 600;

/**
 * A change that Ask AI asks for (DAN-281): what it does, to whom, and every
 * value that it sends. The words are the cloud's, from its own records. Nothing
 * happens until Dan says yes here, and the cloud wants to see that yes.
 */
export function ChangeCard({ change: { call, card, isNew } }: { change: WaitingChange }) {
  const { chat } = useAskAi();
  const { changing } = useAskAiChat();
  const titleId = useId();
  const isBusy = changing !== null;

  useEffect(() => {
    if (isNew) dropHastyPress(HASTY_MS);
  }, [isNew, card.seal]);

  /** The next card can come to stand here with the same two buttons. The second press of a double click is no answer to that one. */
  function answer(event: MouseEvent, give: (id: string) => Promise<void>) {
    if (isBusy) return;
    dropSecondPress(event.timeStamp);
    void give(call.id);
  }

  return (
    <div className="ask-card" role="group" aria-labelledby={titleId} data-testid="ask-card">
      <p className="meta">{isNew ? "This has changed since you read it. Nothing has happened yet: read it again." : "Nothing has happened yet."}</p>
      <h3 id={titleId}>{card.title}</h3>
      <AboutLines about={card.about} />
      <ul className="ask-will">
        {card.will.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <Facts name="What it sends" facts={sent(call.args)} />
      <div className="ask-card-foot">
        <Button variant={card.danger ? "danger" : "accent"} aria-disabled={isBusy || undefined} onClick={(event) => answer(event, chat.confirm)} data-testid="ask-confirm">
          {changing === call.id ? "Working…" : "Confirm"}
          <span className="sr-only">: {card.button}</span>
        </Button>
        <Button aria-disabled={isBusy || undefined} onClick={(event) => answer(event, chat.decline)} data-testid="ask-decline">
          Don&apos;t do it
        </Button>
      </div>
    </div>
  );
}
