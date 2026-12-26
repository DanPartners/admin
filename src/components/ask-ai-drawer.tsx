"use client";

import { Maximize2, SquarePen, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef } from "react";
import { backStep } from "@/lib/back-step";
import { dropSecondPress } from "@/lib/double-press";
import { rememberFocus } from "@/lib/focus-back";
import { PHONE } from "@/lib/frame";
import { keepFocus } from "@/lib/keep-focus";
import { ASK_AI } from "@/lib/nav";
import { useAskAi, useAskAiChat } from "./ask-ai";
import { AskAiPanel } from "./ask-ai-lazy";
import { useLayerLinks } from "./use-layer-links";

/**
 * Ask AI beside the page, or over it where there is no room for both. It is one
 * element in either shape, so the chat stays where it was when the window
 * changes. The frame decides which of the two it is (shell.tsx, frame.css).
 */
export function AskAiDrawer({ isBeside }: { isBeside: boolean }) {
  const { close, newChat } = useAskAi();
  const { messages, changing } = useAskAiChat();
  const box = useRef<HTMLElement>(null);
  const onLink = useLayerLinks(close);

  useLayoutEffect(() => {
    const drawer = box.current;
    if (!drawer) return;
    const giveBack = rememberFocus(drawer);
    const letGo = keepFocus(drawer);
    drawer.focus({ preventScroll: true });
    return () => {
      letGo?.();
      giveBack();
    };
  }, []);

  useEffect(() => {
    const drawer = box.current;
    if (isBeside || !drawer) return;
    // The window became narrower: what is under it now cannot have the focus.
    if (!drawer.contains(document.activeElement)) drawer.focus({ preventScroll: true });
    // On a phone it is all of the screen, so Back closes it first.
    return window.matchMedia(PHONE).matches ? backStep.cover(close) : undefined;
  }, [isBeside, close]);

  return (
    <aside
      ref={box}
      className="ask-drawer"
      tabIndex={-1}
      role={isBeside ? undefined : "dialog"}
      aria-modal={isBeside ? undefined : true}
      aria-label={ASK_AI.label}
      onClickCapture={isBeside ? undefined : onLink}
      onKeyDown={(event) => {
        // Escape also takes back a word that is being typed in Chinese.
        if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
        event.stopPropagation();
        close();
      }}
      data-testid="ask-ai"
    >
      <div className="ask-head">
        <ASK_AI.icon size={18} aria-hidden />
        <h2>{ASK_AI.label}</h2>
        {messages.length > 0 ? (
          <button type="button" className="round" aria-label="New chat" title="New chat" aria-disabled={changing !== null || undefined} onClick={newChat} data-testid="new-chat">
            <SquarePen size={18} aria-hidden />
          </button>
        ) : null}
        <Link href={ASK_AI.href} className="round" aria-label="Open Ask AI on a page of its own" title="On a page of its own">
          <Maximize2 size={18} aria-hidden />
        </Link>
        <button
          type="button"
          className="round"
          aria-label="Close Ask AI"
          title="Close"
          onClick={(event) => {
            dropSecondPress(event.timeStamp);
            close();
          }}
        >
          <X size={18} aria-hidden />
        </button>
      </div>
      <AskAiPanel />
    </aside>
  );
}
