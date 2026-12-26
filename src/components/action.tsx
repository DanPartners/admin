"use client";

import { ExternalLink, TriangleAlert } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type FormEvent, type MouseEvent } from "react";
import type { Actions, Asked, Field, Shown } from "@/lib/action";
import { dropHastyPress } from "@/lib/double-press";
import { BUSY_WORDS, shopsAreBusy } from "@/lib/shop";
import { CopyButton } from "./copy-button";
import { Layer, LEAVE_MS } from "./layer";
import { Button, buttonClass, Problem, TextArea, TextField } from "./ui";
import { useLeaveWarning } from "./use-leave-warning";
import { useMediaQuery } from "./use-media-query";
import { useNow } from "./use-now";

/**
 * The one place that asks before something is done, and shows what is shown only
 * once (src/lib/action.ts). It belongs to the frame.
 */
export function Questions({ actions }: { actions: Actions }) {
  const asked = useSyncExternalStore(actions.subscribe, actions.read, () => null);
  // Its words stay while it leaves. Then they go, so that a link that was shown once is not left behind.
  const [drawn, setDrawn] = useState<Asked | null>(null);
  if (asked && asked !== drawn) setDrawn(asked);
  const leaving = drawn !== null && asked === null;
  useEffect(() => {
    if (!leaving) return;
    const gone = window.setTimeout(() => setDrawn(null), LEAVE_MS);
    return () => window.clearTimeout(gone);
  }, [leaving]);
  return drawn ? <Question key={drawn.id} asked={drawn} open={!leaving} actions={actions} /> : null;
}

function Question({ asked, open, actions }: { asked: Asked; open: boolean; actions: Actions }) {
  const id = useId();
  const { action, shown, busy, problem, code, reasons, leaves, testId } = asked;
  const isDanger = !shown && action?.danger === true;
  // A finger does not get the keyboard at once: it would cover half of the question.
  const byFinger = useMediaQuery("(any-pointer: coarse)");
  const now = useNow();

  // It was closed while it was being done, or a form made what it shows.
  const [byItself] = useState(shown !== null || problem !== null);
  useLeaveWarning(open && shown !== null && !shown.open && !asked.taken);

  // Other buttons stand where the pressed one was.
  const part = useRef<HTMLFormElement>(null);
  const stage = leaves ? "leaves" : shown ? "shown" : "asks";
  const stageBefore = useRef(stage);
  useLayoutEffect(() => {
    if (stageBefore.current === stage) return;
    stageBefore.current = stage;
    dropHastyPress();
    part.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
  }, [stage]);

  return (
    <Layer open={open} onClose={actions.close} kind="question" role="alertdialog" labelledBy={`${id}-title`} describedBy={`${id}-body`} byItself={byItself} testId={`${testId}-dialog`}>
      <form
        ref={part}
        noValidate
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          if (!shown) void actions.confirm();
        }}
      >
        <div className={isDanger ? "question-head is-danger" : "question-head"}>
          {isDanger ? <TriangleAlert size={20} aria-hidden /> : null}
          <h2 id={`${id}-title`} tabIndex={-1} data-autofocus={(!shown && action?.field && byFinger) || undefined}>
            {shown?.title ?? action?.title}
          </h2>
        </div>
        {shown ? (
          <ShownOnce id={id} shown={shown} asked={asked} actions={actions} />
        ) : action ? (
          <>
            <div className="question-body" id={`${id}-body`}>
              {action.stopsShop && shopsAreBusy(now) ? (
                <p>
                  <strong>{BUSY_WORDS}</strong>
                </p>
              ) : null}
              {action.body}
            </div>
            {action.field ? <Typed field={action.field} asked={asked} actions={actions} focus={!byFinger} /> : null}
            {problem ? (
              <div className="mt-4">
                <Problem>
                  {problem} {code ? action.refused?.(code, asked.typed.trim(), reasons) : null}
                </Problem>
              </div>
            ) : null}
            <div className="layer-actions">
              <Button type="submit" variant={action.danger ? "danger" : "accent"} aria-disabled={busy || undefined} onClick={notTheSecondPress} data-testid={`${testId}-confirm`}>
                {busy ? "Working…" : action.confirm}
              </Button>
              {/* What is under way cannot be called back, so then it only closes. */}
              <Button onClick={actions.close} data-autofocus={!action.field || undefined} data-testid={`${testId}-cancel`}>
                {busy ? "Close" : action.danger ? "Keep as it is" : "Cancel"}
              </Button>
            </div>
          </>
        ) : null}
      </form>
    </Layer>
  );
}

/** The end of a double click on what opened the question is not a yes. */
function notTheSecondPress(event: MouseEvent) {
  if (event.detail > 1) event.preventDefault();
}

function Typed({ field, asked, actions, focus }: { field: Field; asked: Asked; actions: Actions; focus: boolean }) {
  const shared = {
    label: field.label,
    hint: field.hint,
    problem: asked.wrong,
    mono: field.mono,
    placeholder: field.placeholder,
    maxLength: field.maxLength,
    value: asked.typed,
    readOnly: asked.busy,
    className: "mt-4",
    "data-autofocus": focus || undefined,
    "data-testid": field.testId,
  };
  if (field.kind === "text") return <TextArea {...shared} onChange={(event) => actions.type(event.target.value)} />;
  return (
    <TextField
      {...shared}
      type={field.kind === "email" ? "email" : "text"}
      autoComplete="off"
      autoCapitalize="off"
      autoCorrect="off"
      spellCheck={false}
      onChange={(event) => actions.type(event.target.value)}
    />
  );
}

/** A link or a key that the cloud shows once: to copy, or for Dan alone to open. */
function ShownOnce({ id, shown, asked, actions }: { id: string; shown: Shown; asked: Asked; actions: Actions }) {
  const { taken, leaves } = asked;
  const { delivery } = shown;
  return (
    <>
      <div className="question-body" id={`${id}-body`}>
        <p>{shown.note}</p>
        {delivery ? (
          <p className={delivery.tone === "bad" ? "notice-bad" : delivery.tone === "quiet" ? "notice" : "notice-ok"} data-testid="email-status" data-email-status={delivery.code}>
            {delivery.text}
          </p>
        ) : null}
      </div>
      {shown.open ? null : (
        <input readOnly aria-label={shown.title} className="mt-4 field font-mono" value={shown.value} onFocus={(event) => event.target.select()} data-testid="shown-value" />
      )}
      {leaves ? (
        <div key="leaves" className="layer-actions" role="group" aria-labelledby={`${id}-leave`}>
          <p id={`${id}-leave`} className="basis-full">
            <strong>Leave without copying it?</strong> It is not shown again.
          </p>
          <Button variant="danger" onClick={actions.leave} data-testid="shown-leave">
            Leave
          </Button>
          <Button onClick={actions.close} data-autofocus>
            Stay here
          </Button>
        </div>
      ) : shown.open ? (
        <div key="open" className="layer-actions">
          {/* It opens once, so the question goes with the press. */}
          <a href={shown.value} target="_blank" rel="noopener noreferrer" className={buttonClass("accent")} onClick={actions.leave} data-autofocus data-testid="shown-open">
            {shown.open}
            <ExternalLink size={16} aria-hidden />
          </a>
          <Button onClick={actions.close}>Not now</Button>
        </div>
      ) : (
        <div key="copy" className="layer-actions">
          <CopyButton value={shown.value} tone={taken ? "neutral" : "accent"} onCopied={actions.took} data-autofocus data-testid="shown-copy" />
          <Button variant={taken ? "accent" : "neutral"} onClick={actions.close} data-testid="shown-close">
            Close
          </Button>
        </div>
      )}
    </>
  );
}
