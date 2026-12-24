"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { buttonClass, type ButtonSize, type ButtonTone } from "./button-style";

/** What came of it is said in the button for this long. */
const SAID_MS = 2000;

/**
 * Copies `value` and says so. `what` tells a screen reader what is copied. With
 * `bare` it is only the icon, for a value on a line of its own.
 */
export function CopyButton({
  value,
  label = "Copy",
  what,
  bare = false,
  tone = "neutral",
  size = "md",
  className = "",
  onCopied,
  ...rest
}: {
  value: string;
  label?: string;
  what?: string;
  bare?: boolean;
  tone?: ButtonTone;
  size?: ButtonSize;
  className?: string;
  /** It is on the clipboard. */
  onCopied?: () => void;
  "data-autofocus"?: boolean;
  "data-testid"?: string;
}) {
  const [said, setSaid] = useState<"Copied" | "Could not copy" | null>(null);
  useEffect(() => {
    if (!said) return;
    const timer = window.setTimeout(() => setSaid(null), SAID_MS);
    return () => window.clearTimeout(timer);
  }, [said]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setSaid("Copied");
      onCopied?.();
    } catch {
      // A browser can refuse it. The value is on the screen, to be marked and copied by hand.
      setSaid("Could not copy");
    }
  }

  const words = said ?? label;
  return (
    <button
      {...rest}
      type="button"
      className={bare ? `copy-icon ${className}` : `${buttonClass(tone, size)} ${className}`}
      aria-label={what ? `${words} ${what}` : bare ? words : undefined}
      title={bare ? words : undefined}
      onClick={() => void copy()}
    >
      {said === "Copied" ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
      {bare ? null : words}
      {/* The name of a button that has the focus is not read again as it changes. */}
      <span className="sr-only" role="status">
        {said && what ? `${said} ${what}` : said}
      </span>
    </button>
  );
}
