import { TriangleAlert } from "lucide-react";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { buttonClass } from "./button-style";

/** What could not be read, with a way to ask again. In a card it is a row of that card. */
export function LoadError({
  children,
  busy = false,
  warn = false,
  onRetry,
  testId = "problem",
}: {
  children: ReactNode;
  /** It is being asked again. */
  busy?: boolean;
  /** Amber: not a fault of Dan's cloud. */
  warn?: boolean;
  onRetry?: () => void;
  testId?: string;
}) {
  const line = useRef<HTMLDivElement>(null);
  // A good answer takes this line away, and with it the button that was pressed. What held the line has the focus then.
  useLayoutEffect(() => {
    const here = line.current;
    return () => {
      const place = here?.contains(document.activeElement) ? here.closest<HTMLElement>("section, dialog, main") : null;
      if (!place) return;
      place.tabIndex = -1;
      place.focus({ preventScroll: true });
    };
  }, []);
  return (
    <div ref={line} className={warn ? "problem-line is-warn" : "problem-line"} role="alert" data-testid={testId}>
      <TriangleAlert size={18} aria-hidden />
      <p>{children}</p>
      {onRetry ? (
        <button
          type="button"
          className={buttonClass("neutral", "sm")}
          aria-disabled={busy || undefined}
          onClick={() => {
            // Not `disabled`: the button would lose the focus it was pressed with.
            if (!busy) onRetry();
          }}
        >
          {busy ? "Trying again…" : "Try again"}
        </button>
      ) : null}
    </div>
  );
}
