"use client";

import { clock } from "@/lib/format";

/** "Read at 18:42", with Look again: at the foot of whatever can have changed since. */
export function ReadAt({ at, busy, onAgain, what }: { at: number | null; busy: boolean; onAgain: () => void; /** What is read again, for a screen reader: "the shops". */ what?: string }) {
  if (at === null) return null;
  return (
    <p className="read-at">
      <span data-testid="read-at">Read at {clock(new Date(at).toISOString())}</span>{" "}
      <button
        type="button"
        className="link-button"
        aria-disabled={busy || undefined}
        onClick={() => {
          if (!busy) onAgain();
        }}
        data-testid="look-again"
      >
        {busy ? "Looking…" : "Look again"}
        {what ? <span className="sr-only">, {what}</span> : null}
      </button>
    </p>
  );
}
