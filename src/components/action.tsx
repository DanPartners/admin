"use client";

import { useEffect, useState } from "react";
import { MoreIcon } from "./icons";
import { Button, buttonClass, CopyButton, Dialog, MENU_ROW, Problem, Switch, useReveal } from "./ui";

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
 * One of Dan's actions: a dialog that says what will happen and asks to
 * confirm, then what came back (a link, shown once). A button opens it
 * (ActionButton), or a line of a small menu (ActionMenu).
 */
export type Action = {
  /** The words on its button, or on its line in a menu. */
  label: string;
  title: string;
  body: React.ReactNode;
  confirm: string;
  /** It takes something away, or stops it: its last press is the danger red. What opens the dialog never is (DAN-226). */
  danger?: boolean;
  run: () => Promise<Shown | void>;
  onDone?: () => void;
  testId?: string;
  /** False keeps the dialog's confirm button off, e.g. until a form is filled in, or Dan types a shop's address name (DAN-160). */
  ready?: boolean;
};

export function ActionDialog({ open, onClose, title, body, confirm, danger = false, run, onDone, testId, ready = true }: Omit<Action, "label"> & { open: boolean; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [shown, setShown] = useState<Shown>(null);
  // Closed by Dan: what it showed stays in it while it sinks away (0.26s, globals.css), then goes, so a link or a key shown once is not left in the page.
  const [left, setLeft] = useState(false);
  const clear = () => {
    setLeft(false);
    setProblem(null);
    setShown(null);
  };
  if (open && left) clear();
  useEffect(() => {
    if (!left) return;
    const gone = setTimeout(clear, 300);
    return () => clearTimeout(gone);
  }, [left]);
  const close = () => {
    onClose();
    setLeft(true);
    // A link is shown first; the page refreshes once it is closed, so
    // the refresh cannot take the dialog (and the link) away before it is copied.
    if (shown) onDone?.();
  };
  const act = () => {
    if (busy || !ready) return;
    setBusy(true);
    setProblem(null);
    run()
      .then((result) => {
        if (result) {
          setLeft(false);
          setShown(result);
          return;
        }
        onClose();
        onDone?.();
      })
      .catch((error: unknown) => {
        setLeft(false);
        setProblem(error instanceof Error ? error.message : "That did not work.");
      })
      .finally(() => setBusy(false));
  };
  // Closed while it was still working, it comes back with what it made or what went wrong: a link is shown only once, and a failure is never silent.
  const showing = open || (!left && (shown !== null || problem !== null));
  return (
    <Dialog open={showing} title={shown ? shown.label : title} onClose={close} testId={testId ? `${testId}-dialog` : undefined}>
      {shown ? (
        <div className="space-y-4">
          <p role="status">{shown.note}</p>
          {shown.delivery ? (
            <p className={shown.delivery.tone === "bad" ? "notice-bad" : shown.delivery.tone === "quiet" ? "notice text-ink-soft" : "notice-ok"} data-testid="email-status" data-email-status={shown.delivery.code}>
              {shown.delivery.text}
            </p>
          ) : null}
          {shown.open ? (
            <div className="flex flex-wrap justify-end gap-2">
              <Button onClick={close}>Not now</Button>
              <a href={shown.value} target="_blank" rel="noopener noreferrer" className={buttonClass("accent")} onClick={close} autoFocus data-testid="shown-open">
                {shown.open}
              </a>
            </div>
          ) : (
            <>
              <div className="flex gap-2">
                <input readOnly aria-label={shown.label} className="min-w-0 flex-1 field font-mono text-sm" value={shown.value} data-testid="shown-value" onFocus={(e) => e.target.select()} />
                <CopyButton value={shown.value} autoFocus />
              </div>
              <div className="flex justify-end">
                <Button variant="accent" onClick={close}>
                  Done
                </Button>
              </div>
            </>
          )}
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            act();
          }}
        >
          <div className="space-y-3">{body}</div>
          <Problem>{problem}</Problem>
          <div className="flex flex-wrap justify-end gap-2">
            <Button onClick={close}>{danger ? "Keep as it is" : "Cancel"}</Button>
            <Button type="submit" variant={danger ? "danger" : "accent"} disabled={busy || !ready} data-testid={testId ? `${testId}-confirm` : undefined}>
              {busy ? "Working…" : confirm}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

/** A button that asks first. */
export function ActionButton({
  label,
  variant = "neutral",
  icon,
  disabled,
  switchOn,
  ...action
}: Action & {
  variant?: "accent" | "ink" | "neutral";
  /** A small picture before the words. */
  icon?: React.ReactNode;
  disabled?: boolean;
  /** Shown as an on and off switch instead of a button (`label` names it for a screen reader). It still asks first. */
  switchOn?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {switchOn === undefined ? (
        <Button variant={variant} onClick={() => setOpen(true)} data-testid={action.testId} disabled={disabled}>
          {icon}
          {label}
        </Button>
      ) : (
        <Switch on={switchOn} label={label} onClick={() => setOpen(true)} testId={action.testId} disabled={disabled} />
      )}
      <ActionDialog {...action} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/**
 * The small menu at the end of a row or a title, for what should not be one
 * press away: Remove, Suspend (DAN-226). Each still asks. The dialogs sit
 * beside the menu and not in it, so the menu closing cannot take away a
 * dialog, or a link shown once.
 */
export function ActionMenu({ label, actions, testId = "more" }: { label: string; actions: Action[]; testId?: string }) {
  const menu = useReveal();
  const [chosen, setChosen] = useState<string | null>(null);
  if (actions.length === 0) return null;
  return (
    <div className="relative" {...menu.box}>
      <button type="button" className={buttonClass("neutral", "icon")} aria-label={label} title={label} data-testid={testId} {...menu.button}>
        <MoreIcon />
      </button>
      {menu.open ? (
        <ul id={menu.panelId} className="absolute top-full right-0 z-10 mt-1.5 min-w-56 rounded-panel bg-paper-raised p-1.5 shadow-float" data-testid={`${testId}-menu`}>
          {actions.map((action) => (
            <li key={action.label}>
              <button type="button" className={MENU_ROW} onClick={() => menu.choose(() => setChosen(action.label))} data-testid={action.testId}>
                {action.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {actions.map(({ label: name, ...action }) => (
        <ActionDialog key={name} {...action} open={chosen === name} onClose={() => setChosen(null)} />
      ))}
    </div>
  );
}
