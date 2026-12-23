"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { buttonClass, type ButtonSize, type ButtonTone } from "./button-style";

export { buttonClass, type ButtonSize, type ButtonTone };

/*
 * The dashboard's building blocks (src/components/ui.tsx there), the ones an
 * admin page needs (DAN-227). A page builds from these and from the type-*,
 * notice and field classes in globals.css, and does not write a label, a
 * field or a notice out by hand.
 */

export function Button({ variant = "neutral", size = "md", className = "", ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonTone; size?: ButtonSize }) {
  return <button type="button" {...props} className={`${buttonClass(variant, size)} ${className}`} />;
}

/** Copies `value` and says so for two seconds. `name` tells a screen reader what is copied. */
export function CopyButton({ value, name, ...props }: Omit<React.ComponentProps<typeof Button>, "onClick" | "children" | "value" | "name"> & { value: string; name?: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const words = copied ? "Copied" : "Copy";
  return (
    <Button
      {...props}
      aria-label={name ? `${words} ${name}` : undefined}
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(
          () => setCopied(true),
          () => undefined,
        );
      }}
    >
      {words}
    </Button>
  );
}

/** An on and off switch: grey off, green on. Pressing it asks `onClick`; the state shown is `on` until the caller changes it. */
export function Switch({ on, label, onClick, testId, disabled }: { on: boolean; label: string; onClick: () => void; testId?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
      data-on={on ? "true" : "false"}
      className="group grid h-control w-16 shrink-0 cursor-pointer place-items-center rounded-control disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span aria-hidden className={`relative h-[2.125rem] w-15 rounded-full transition-colors duration-200 ${on ? "bg-ok" : "bg-tint-4 group-enabled:group-hover:bg-tint-5"}`}>
        <span className={`absolute top-[3px] left-[3px] size-7 rounded-full bg-white shadow-switch transition-transform duration-250 ease-travel motion-reduce:transition-none ${on ? "translate-x-[1.625rem]" : ""}`} />
      </span>
    </button>
  );
}

/** The space between a segmented track and the highlight on it. */
const INSET = 4;

/** A choice of a few, side by side: Today, 7 days, 30 days. The highlight slides to a new choice; each segment is a full 44px tap. */
export function Segmented({ label, children }: { label: string; children: React.ReactNode }) {
  const track = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLSpanElement>(null);
  // Every render: the chosen segment may have changed.
  useLayoutEffect(() => {
    const box = track.current;
    const knob = mark.current;
    if (!box || !knob) return;
    const place = () => {
      const chosen = box.querySelector<HTMLElement>(':scope > [aria-pressed="true"]');
      if (!chosen) {
        knob.style.opacity = "0";
        return;
      }
      // The first placing is where it is, with no slide in from the edge.
      const first = knob.dataset.placed !== "true";
      if (first) knob.style.transition = "none";
      knob.style.width = `${chosen.offsetWidth - 2 * INSET}px`;
      knob.style.height = `${chosen.offsetHeight - 2 * INSET}px`;
      knob.style.transform = `translate(${chosen.offsetLeft + INSET}px, ${chosen.offsetTop + INSET}px)`;
      knob.style.opacity = "1";
      if (first) {
        void knob.offsetWidth;
        knob.style.transition = "";
        knob.dataset.placed = "true";
      }
    };
    place();
    const resized = new ResizeObserver(place);
    resized.observe(box);
    return () => resized.disconnect();
  });
  return (
    <div ref={track} role="group" aria-label={label} className="relative inline-flex rounded-control bg-tint-2">
      <span ref={mark} aria-hidden className="pointer-events-none absolute top-0 left-0 rounded-thumb bg-paper-raised opacity-0 shadow-knob transition-[transform,width] duration-250 ease-travel motion-reduce:transition-none" />
      {children}
    </div>
  );
}

/** One segment of a Segmented choice. */
export function Segment({ pressed, ...props }: Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "type" | "className"> & { pressed: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      {...props}
      className={`relative min-h-control cursor-pointer rounded-control px-4 font-medium whitespace-nowrap transition-colors duration-150 ${pressed ? "text-ink" : "text-ink-soft hover:text-ink"}`}
    />
  );
}

export function PageTitle({ title, lede, action, tags }: { title: string; lede?: React.ReactNode; action?: React.ReactNode; tags?: React.ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
      <div className="min-w-0 max-w-read flex-1 basis-72">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="type-page wrap-anywhere">{title}</h1>
          {tags}
        </div>
        {lede ? <div className="mt-2 type-lede text-ink-soft">{lede}</div> : null}
      </div>
      {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
    </header>
  );
}

/** A section of a page, on its own card. */
export function Section({ title, action, children, testId, className = "" }: { title: string; action?: React.ReactNode; children: React.ReactNode; testId?: string; className?: string }) {
  return (
    <section className={`section-card ${className}`} data-testid={testId}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className="type-section">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export type PillTone = "quiet" | "ok" | "warn" | "accent";

const PILL_TONES: Record<PillTone, string> = {
  quiet: "bg-tint-2 text-ink-soft",
  ok: "bg-ok-soft text-ok-ink",
  warn: "bg-warn-soft text-warn-ink",
  accent: "bg-accent-soft text-accent-deep",
};

/** A status word: Active, Test, Ready to connect. Green is on, amber to keep an eye on, red to act on. */
export function Pill({ tone = "quiet", children, testId }: { tone?: PillTone; children: React.ReactNode; testId?: string }) {
  return (
    <span className={`inline-flex items-center rounded-small px-2.5 py-1 text-sm leading-5 font-semibold whitespace-nowrap ${PILL_TONES[tone]}`} data-testid={testId} data-tone={tone}>
      {children}
    </span>
  );
}

/** Something went wrong, read out at once. */
export function Problem({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p className="my-3 notice-bad" role="alert" data-testid="problem">
      {children}
    </p>
  );
}

/** A list with nothing in it says what it is empty of, and what would put something there. */
export function Empty({ children, testId }: { children: React.ReactNode; testId?: string }) {
  return (
    <p className="tile px-5 py-6 text-ink-soft" data-testid={testId}>
      {children}
    </p>
  );
}

export function Loading() {
  return (
    <p className="text-ink-soft" role="status">
      Loading…
    </p>
  );
}

/** Label and value, one under another: the facts of a shop or a domain. */
export function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-baseline gap-3 py-1.5 sm:grid-cols-[9.5rem_minmax(0,1fr)]">
      <dt className="type-label text-ink-soft">{label}</dt>
      <dd className="wrap-anywhere">{children}</dd>
    </div>
  );
}

/** One number with its name over it. */
export function Figure({ label, children, note, testId }: { label: string; children: React.ReactNode; note?: React.ReactNode; testId?: string }) {
  return (
    <div>
      <dt className="type-label text-ink-soft">{label}</dt>
      <dd>
        <span className="type-number" data-testid={testId}>
          {children}
        </span>
        {note ? <span className="block type-hint text-ink-soft">{note}</span> : null}
      </dd>
    </div>
  );
}

/**
 * One value of a row in a list: its name is over the column on a computer,
 * and beside the value on anything narrower. A screen reader always has both.
 */
export function Cell({ label, children, testId, end = false }: { label: string; children: React.ReactNode; testId?: string; end?: boolean }) {
  return (
    <div className={`flex min-w-0 items-baseline gap-1.5 lg:block ${end ? "lg:text-right" : ""}`}>
      <dt className="type-hint text-ink-soft lg:sr-only">{label}</dt>
      <dd className="min-w-0 wrap-anywhere tabular-nums" data-testid={testId}>
        {children}
      </dd>
    </div>
  );
}

/** The names over a list's columns, on a computer. Each row says them again to a screen reader (Cell), so these are only for the eye. */
export function ColumnNames({ names, className }: { names: { name: string; end?: boolean }[]; className: string }) {
  return (
    <div aria-hidden className={`hidden px-(--spacing-card) pb-2 type-label text-ink-soft lg:grid ${className}`}>
      {names.map(({ name, end }) => (
        <span key={name} className={end ? "text-right" : ""}>
          {name}
        </span>
      ))}
    </div>
  );
}

type FieldProps = { label: string; hint?: React.ReactNode; className?: string };

/** What a field, a choice and a text area share: the label over it and the hint under it. */
function Field({ id, label, hint, className = "", children }: FieldProps & { id: string; children: React.ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block type-label text-ink-soft">
        {label}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="mt-2 type-hint text-ink-soft">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** `mono`: letters of one width, for an address or an id, where every character counts. */
export function TextField({ label, hint, className, mono = false, ...props }: Omit<React.InputHTMLAttributes<HTMLInputElement>, "className" | "id"> & FieldProps & { mono?: boolean }) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} className={className}>
      <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...props} className={`field placeholder:text-ink-soft ${mono ? "font-mono" : ""} ${props.type === "file" ? "py-1" : ""}`} />
    </Field>
  );
}

export function SelectField({ label, hint, className, ...props }: Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "className" | "id"> & FieldProps) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} className={className}>
      <select id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...props} className="field" />
    </Field>
  );
}

export function TextArea({ label, hint, className, mono = false, ...props }: Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "className" | "id"> & FieldProps & { mono?: boolean }) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} className={className}>
      <textarea id={id} aria-describedby={hint ? `${id}-hint` : undefined} rows={3} {...props} className={`block field py-2 placeholder:text-ink-soft ${mono ? "font-mono text-sm" : ""}`} />
    </Field>
  );
}

/** Part of a page kept folded until it is asked for. */
export function Folded({ summary, open, children, testId }: { summary: string; open?: boolean; children: React.ReactNode; testId?: string }) {
  return (
    <details open={open} data-testid={testId}>
      <summary className="min-h-control w-fit cursor-pointer py-2.5 font-medium">{summary}</summary>
      {children}
    </details>
  );
}

/** A modal dialog, open while `open` is true. Escape or a press outside closes it. On a phone it is a sheet from the bottom edge. */
export function Dialog({ open, title, onClose, children, testId }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode; testId?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // Set when this component closes the dialog itself: the browser still fires "close" for that, and it must not read as Dan cancelling.
  const closingQuietly = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const closeQuietly = () => {
      closingQuietly.current = true;
      el.close();
    };
    if (open && !el.open) el.showModal();
    if (!open && el.open) closeQuietly();
    return () => {
      if (el.open) closeQuietly();
    };
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby={titleId}
      data-testid={testId}
      onClose={() => {
        if (closingQuietly.current) {
          closingQuietly.current = false;
          return;
        }
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <h2 id={titleId} className="px-5 pt-6 pb-2 type-section wrap-anywhere sm:px-6">
        {title}
      </h2>
      <div className="px-5 pt-2 pb-6 sm:px-6">{children}</div>
    </dialog>
  );
}

/**
 * A button that shows and hides a panel beside it: the account, the pages on
 * a phone, the More menu of a row (DAN-226). The panel goes with Escape
 * (focus returns to the button), a press outside, focus leaving it, or a
 * choice (`choose`, which puts the focus back on the button first, so a
 * dialog opened by the choice returns there when it closes).
 */
export function useReveal() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return {
    open,
    panelId,
    box: {
      ref: box,
      onBlur: (event: React.FocusEvent) => {
        if (event.relatedTarget && !box.current?.contains(event.relatedTarget as Node)) setOpen(false);
      },
    },
    button: { ref: button, onClick: () => setOpen((was) => !was), "aria-expanded": open, "aria-controls": panelId },
    choose: (then?: () => void) => {
      button.current?.focus();
      setOpen(false);
      then?.();
    },
  };
}

/** One line of a menu: a page, or something to do. A full 44px tap. */
export const MENU_ROW = "flex min-h-control w-full cursor-pointer items-center rounded-row px-3 text-left font-medium transition-colors duration-150 hover:bg-tint-1 active:bg-tint-2";
