"use client";

import { X } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { dropHastyPress } from "@/lib/double-press";
import { Layer } from "./layer";
import { Button, Problem } from "./ui";
import { useLeaveWarning } from "./use-leave-warning";
import { useProblemFocus, type FormProblem } from "./use-problem-focus";

/** Two quick taps on Cancel must not lose what was typed, and two on Keep editing must not send it. */
const HASTY_MS = 500;

type Props = {
  open: boolean;
  title: string;
  /** Something was typed that is not saved yet. */
  isDirty: boolean;
  busy: boolean;
  /** What the red button does: "Make this shop". */
  action: string;
  /** What that button says while it does it. */
  doing?: string;
  /** What the other button says, where nothing is lost by it: "Not now". */
  cancel?: string;
  /** Why it could not be done. A line about one field stands under that field. */
  problem: FormProblem | null;
  onSubmit: () => void;
  onClose: () => void;
  testId?: string;
  children: ReactNode;
};

/**
 * A form beside the list it belongs to, which stays in view and stays where it
 * was. On a phone it is all of the screen. Escape, a press on the page and Back
 * close it, and ask first when that would lose what was typed.
 */
export function SideSheet({ open, title, onClose, testId, ...rest }: Props) {
  const id = useId();
  const [asking, setAsking] = useState(false);
  if (!open && asking) setAsking(false);
  useLeaveWarning(open && rest.isDirty);

  // Escape while it asks means no.
  function close() {
    if (asking) setAsking(false);
    else if (rest.isDirty && !rest.busy) setAsking(true);
    else onClose();
  }

  return (
    <Layer open={open} onClose={close} kind="side" labelledBy={`${id}-title`} testId={testId}>
      <SideForm id={id} title={title} asking={asking} onClose={close} onLeave={onClose} {...rest} testId={testId} />
    </Layer>
  );
}

type FormProps = Omit<Props, "open" | "isDirty"> & { id: string; asking: boolean; onLeave: () => void };

function SideForm({ id, title, asking, busy, action, doing = "Working…", cancel = "Cancel", problem, onSubmit, onClose, onLeave, testId, children }: FormProps) {
  const form = useRef<HTMLFormElement>(null);
  const wasAsking = useRef(false);
  useProblemFocus(form, problem);

  // Two other buttons stand there now. Going back to the form gives the focus back to it.
  useLayoutEffect(() => {
    if (asking === wasAsking.current) return;
    wasAsking.current = asking;
    dropHastyPress(HASTY_MS);
    form.current?.querySelector<HTMLElement>(asking ? "[data-stay]" : 'button[type="submit"]')?.focus();
  }, [asking]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!busy && !asking) onSubmit();
  }

  return (
    <form ref={form} className="side" noValidate onSubmit={submit}>
      <div className="side-head">
        <h2 id={`${id}-title`}>{title}</h2>
        <button type="button" className="round" aria-label="Close" onClick={onClose}>
          <X size={18} aria-hidden />
        </button>
      </div>
      <div className="side-body">
        {problem?.field === null ? <Problem>{problem.text}</Problem> : null}
        {children}
      </div>
      <div className={asking ? "side-foot is-leaving" : "side-foot"}>
        {asking ? (
          <>
            <p role="alert">
              <strong>Leave without saving?</strong> What you typed goes.
            </p>
            <Button onClick={onClose} data-stay>
              Keep editing
            </Button>
            <Button variant="danger" onClick={onLeave}>
              Leave
            </Button>
          </>
        ) : (
          <>
            {/* Not `disabled`: that would take the focus from it while it works. */}
            <Button type="submit" variant="accent" aria-disabled={busy || undefined} data-testid={testId && `${testId}-save`}>
              {busy ? doing : action}
            </Button>
            <Button onClick={onClose}>{busy ? "Close" : cancel}</Button>
          </>
        )}
      </div>
    </form>
  );
}
