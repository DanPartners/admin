"use client";

import Link from "next/link";
import { keepFocus } from "@/lib/keep-focus";
import { ASK_AI, PROVIDER_KEYS_PATH } from "@/lib/nav";
import { useAskAi, useAskAiChat } from "./ask-ai";
import { AskAiPanel } from "./ask-ai-lazy";
import { Head } from "./head";
import { Button, buttonClass } from "./ui";

/** Ask AI on a page of its own (DAN-281): the same chat as in the drawer. */
export function AskAiView() {
  const { newChat } = useAskAi();
  const { messages, changing } = useAskAiChat();
  return (
    <div className="ask-page" ref={keepFocus} tabIndex={-1}>
      <Head
        title={ASK_AI.label}
        actions={
          messages.length > 0 ? (
            <Button aria-disabled={changing !== null || undefined} onClick={newChat} data-testid="new-chat">
              New chat
            </Button>
          ) : (
            <Link href={PROVIDER_KEYS_PATH} className={buttonClass()}>
              AI keys
            </Link>
          )
        }
      />
      <AskAiPanel onItsPage />
    </div>
  );
}
