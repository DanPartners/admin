"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { dropSecondPress } from "@/lib/double-press";
import { ASK_AI } from "@/lib/nav";
import { useAskAi, useAskAiState } from "./ask-ai";

/** Opens Ask AI beside any page: a row in the menu, or a round button at the top of every page on a phone. */
export function AskAiButton({ compact = false }: { compact?: boolean }) {
  const { open, close } = useAskAi();
  const isOpen = useAskAiState((state) => state.isOpen);
  const isItsPage = usePathname() === ASK_AI.href;

  if (compact) {
    return isItsPage ? null : (
      <button
        type="button"
        className="round"
        aria-label={ASK_AI.label}
        aria-expanded={isOpen}
        onClick={(event) => {
          // It lies over all of the page there, this button too.
          dropSecondPress(event.timeStamp);
          open();
        }}
        data-testid="open-ask-ai"
      >
        <ASK_AI.icon size={18} aria-hidden />
      </button>
    );
  }
  if (isItsPage) {
    return (
      <Link href={ASK_AI.href} className="menu-row" aria-current="page" data-testid="open-ask-ai">
        <Words />
      </Link>
    );
  }
  return (
    <button type="button" className="menu-row" aria-expanded={isOpen} onClick={isOpen ? close : open} data-testid="open-ask-ai">
      <Words />
    </button>
  );
}

function Words() {
  return (
    <>
      <ASK_AI.icon size={18} aria-hidden />
      <span className="menu-label">{ASK_AI.label}</span>
    </>
  );
}
