"use client";

import { useState } from "react";
import { clock } from "@/lib/format";

/** "Read at 18:42", with Look again: at the foot of whatever can have changed since. */
export function ReadAt({ at, busy, onAgain, what }: { at: number | null; busy: boolean; onAgain: () => void; /** What is read again, for a screen reader: "the shops". */ what?: string }) {
  /** When the last one was read as Dan pressed the button. */
  const [askedAt, setAskedAt] = useState<number | null>(null);
  if (at === null) return null;
  const time = clock(new Date(at).toISOString());
  return (
    <p className="read-at">
      <span data-testid="read-at">Read at {time}</span>{" "}
      <button
        type="button"
        className="link-button"
        aria-disabled={busy || undefined}
        onClick={() => {
          if (busy) return;
          setAskedAt(at);
          onAgain();
        }}
        data-testid="look-again"
      >
        {busy ? "Looking…" : "Look again"}
        {what ? <span className="sr-only">, {what}</span> : null}
      </button>
      {/* A page also reads by itself, and nobody has to hear of that. */}
      <span className="sr-only" role="status">
        {askedAt !== null && askedAt !== at && !busy ? `Read again at ${time}` : ""}
      </span>
    </p>
  );
}
