"use client";

import { useLayoutEffect } from "react";

/**
 * The name of the browser's tab, once it is known: "Lotus House · Dan admin".
 * Never an email, because a tab's name is kept in the browser's history. The
 * page's own name comes back when this goes.
 */
export function useTitle(title: string | null | undefined) {
  useLayoutEffect(() => {
    if (!title) return;
    /** The page's own name, and ours as the browser gives it back: with single spaces, whatever a shop's name has. */
    let own = document.title;
    let ours: string | null = null;
    const say = () => {
      if (document.title === ours) return;
      own = document.title;
      document.title = `${title} · Dan admin`;
      ours = document.title;
    };
    say();
    // Next can put in the page's own name later than this, when it was opened from another page.
    const later = new MutationObserver(say);
    later.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => {
      later.disconnect();
      if (document.title === ours) document.title = own;
    };
  }, [title]);
}
