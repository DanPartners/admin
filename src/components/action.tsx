"use client";

import { useState } from "react";
import { Button, Dialog, Problem, Switch } from "./ui";

/**
 * What an action gives back to show once: a link to copy. With
 * `open`, a link to follow in a new tab instead (its words are the button's):
 * it is for Dan alone and works once, so it is not offered for copying.
 * `delivery` is how the cloud's email of a link went.
 */
export type Shown = {
  label: string;
  value: string;
  note: string;
  open?: string;
  delivery?: { text: string; tone: "plain" | "bad" | "quiet"; code: string };
} | null;

/**
 * One of Dan's actions: a button, then a dialog that says what will happen
 * and asks to confirm, then what came back (a link, shown once).
 */
export function ActionButton({
  label,
  title,
  body,
  confirm,
  variant = "line",
  run,
  onDone,
  testId,
  disabled,
  switchOn,
  className,
  ready = true,
}: {
  label: string;
  title: string;
  body: React.ReactNode;
  confirm: string;
  variant?: "ink" | "accent" | "line" | "danger";
  run: () => Promise<Shown | void>;
  onDone?: () => void;
  testId?: string;
  disabled?: boolean;
  /** Shown as an on or off switch instead of a button (`label` names it for a screen reader). It still asks first. */
  switchOn?: boolean;
  /** Extra classes for the button, e.g. a smaller one in the header. */
  className?: string;
  /** False keeps the dialog's confirm button off, e.g. until Dan types a shop's address name (DAN-160). */
  ready?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [shown, setShown] = useState<Shown>(null);
  const close = () => {
    setOpen(false);
    setProblem(null);
    // A link is shown first; the page refreshes once it is closed, so
    // the refresh cannot take the dialog (and the link) away before it is copied.
    if (shown) onDone?.();
    setShown(null);
  };
  return (
    <>
      {switchOn === undefined ? (
        <Button variant={variant} onClick={() => setOpen(true)} data-testid={testId} disabled={disabled} className={className}>
          {label}
        </Button>
      ) : (
        <Switch on={switchOn} label={label} onClick={() => setOpen(true)} testId={testId} disabled={disabled} />
      )}
      <Dialog open={open} title={shown ? shown.label : title} onClose={close} testId={testId ? `${testId}-dialog` : undefined}>
        {shown ? (
          <>
            <p className="text-sm text-ink-soft">{shown.note}</p>
            {shown.delivery ? (
              <p
                className={`text-sm ${shown.delivery.tone === "bad" ? "text-accent" : shown.delivery.tone === "quiet" ? "text-ink-soft" : ""}`}
                data-testid="email-status"
                data-email-status={shown.delivery.code}
              >
                {shown.delivery.text}
              </p>
            ) : null}
            {shown.open ? (
              <div className="flex justify-end gap-2">
                <Button onClick={close}>Not now</Button>
                <a
                  href={shown.value}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-10 items-center justify-center bg-accent px-4 font-display text-sm font-medium text-on-accent hover:bg-accent-deep"
                  onClick={close}
                  data-testid="shown-open"
                >
                  {shown.open}
                </a>
              </div>
            ) : (
              <>
                <div className="flex gap-2">
                  <input readOnly className="min-w-0 flex-1 border border-rule bg-paper-raised px-2 py-1.5 font-mono text-sm" value={shown.value} data-testid="shown-value" onFocus={(e) => e.target.select()} />
                  <Button onClick={() => void navigator.clipboard?.writeText(shown.value)}>Copy</Button>
                </div>
                <div className="flex justify-end">
                  <Button variant="ink" onClick={close}>
                    Done
                  </Button>
                </div>
              </>
            )}
          </>
        ) : (
          <>
            <div className="text-sm leading-relaxed">{body}</div>
            <Problem>{problem}</Problem>
            <div className="flex justify-end gap-2">
              <Button onClick={close}>Keep as it is</Button>
              <Button
                variant={variant === "danger" ? "danger" : "accent"}
                disabled={busy || !ready}
                data-testid={testId ? `${testId}-confirm` : undefined}
                onClick={() => {
                  setBusy(true);
                  setProblem(null);
                  run()
                    .then((result) => {
                      if (result) {
                        setShown(result);
                        return;
                      }
                      setOpen(false);
                      onDone?.();
                    })
                    .catch((error: unknown) => setProblem(error instanceof Error ? error.message : "That did not work."))
                    .finally(() => setBusy(false));
                }}
              >
                {busy ? "Working…" : confirm}
              </Button>
            </div>
          </>
        )}
      </Dialog>
    </>
  );
}
