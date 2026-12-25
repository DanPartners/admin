"use client";

import { ChevronRight } from "lucide-react";
import { useId } from "react";
import type { Tone } from "@/lib/format";
import { buttonClass, type ButtonSize, type ButtonTone } from "./button-style";

export { buttonClass, type ButtonSize, type ButtonTone };

/*
 * The small parts every page is made of: the dashboard's look (its
 * src/components/ui.tsx) in the sizes of Slashie's admin (DAN-227). A page does
 * not write a label, a field or a tag out by hand.
 */

export function Button({ variant = "neutral", size = "md", className = "", ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonTone; size?: ButtonSize }) {
  return <button type="button" {...props} className={`${buttonClass(variant, size)} ${className}`} />;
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
      className="group grid h-control w-12 shrink-0 cursor-pointer place-items-center rounded-control disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span aria-hidden className={`relative h-6.5 w-11 rounded-full transition-colors duration-200 motion-reduce:transition-none ${on ? "bg-ok" : "bg-tint-4 group-enabled:group-hover:bg-tint-5"}`}>
        <span className={`absolute top-[3px] left-[3px] size-5 rounded-full bg-white shadow-switch transition-transform duration-250 ease-travel motion-reduce:transition-none ${on ? "translate-x-4.5" : ""}`} />
      </span>
    </button>
  );
}

const PILL_TONES: Record<Tone, string> = {
  none: "bg-tint-2 text-ink-soft",
  ok: "bg-ok-soft text-ok-ink",
  warn: "bg-warn-soft text-warn-ink",
  bad: "bg-accent-soft text-accent-deep",
};

/** A tag: Dan Pro, Test, Join request. Green is on, amber to keep an eye on, red to act on. */
export function Pill({ tone = "none", children, testId }: { tone?: Tone; children: React.ReactNode; testId?: string }) {
  return (
    <span className={`inline-flex items-center rounded-small px-2 py-0.5 text-xs leading-5 font-semibold whitespace-nowrap ${PILL_TONES[tone]}`} data-testid={testId} data-tone={tone}>
      {children}
    </span>
  );
}

/** Something went wrong, read out at once. */
export function Problem({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p className="notice-bad" role="alert" data-testid="problem">
      {children}
    </p>
  );
}

type FieldProps = {
  label: string;
  /** The label is only heard: what stands in the field says what it is. */
  hideLabel?: boolean;
  hint?: React.ReactNode;
  problem?: string | null;
  className?: string;
};

/** What a field, a choice and a text area share: the label over it, and the hint and what is wrong under it. */
function Field({ id, label, hideLabel, hint, problem, className = "", children }: FieldProps & { id: string; children: React.ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={id} className={hideLabel ? "sr-only" : "mb-1.5 block type-label text-ink-soft"}>
        {label}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="mt-1.5 type-hint text-ink-soft">
          {hint}
        </p>
      ) : null}
      {problem ? (
        <p id={`${id}-problem`} role="alert" className="mt-1.5 type-hint font-medium text-accent-deep" data-testid="field-problem">
          {problem}
        </p>
      ) : null}
    </div>
  );
}

/** What ties a control to the words around it. */
function ties(id: string, hint: React.ReactNode, problem: string | null | undefined) {
  const described = [hint ? `${id}-hint` : "", problem ? `${id}-problem` : ""].filter(Boolean).join(" ");
  return { id, "aria-describedby": described || undefined, "aria-invalid": problem ? true : undefined };
}

/** `mono`: letters of one width, for an address or an id, where every character counts. */
export function TextField({ label, hideLabel, hint, problem, className, mono = false, ...props }: Omit<React.InputHTMLAttributes<HTMLInputElement>, "className" | "id"> & FieldProps & { mono?: boolean }) {
  const id = useId();
  return (
    <Field id={id} label={label} hideLabel={hideLabel} hint={hint} problem={problem} className={className}>
      <input {...props} {...ties(id, hint, problem)} className={`field placeholder:text-ink-soft ${mono ? "font-mono" : ""} ${props.type === "file" ? "py-[3px] any-pointer-coarse:py-[7px]" : ""}`} />
    </Field>
  );
}

export function SelectField({ label, hideLabel, hint, problem, className, ...props }: Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "className" | "id"> & FieldProps) {
  const id = useId();
  return (
    <Field id={id} label={label} hideLabel={hideLabel} hint={hint} problem={problem} className={className}>
      <select {...props} {...ties(id, hint, problem)} className="field" />
    </Field>
  );
}

export function TextArea({ label, hint, problem, className, mono = false, ...props }: Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "className" | "id"> & Omit<FieldProps, "hideLabel"> & { mono?: boolean }) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} problem={problem} className={className}>
      <textarea rows={3} {...props} {...ties(id, hint, problem)} className={`block field py-2 placeholder:text-ink-soft ${mono ? "font-mono" : ""}`} />
    </Field>
  );
}

/** Part of a page kept folded until it is asked for. */
export function Folded({ summary, open, children, testId }: { summary: React.ReactNode; open?: boolean; children: React.ReactNode; testId?: string }) {
  return (
    <details className="disclosure" open={open} data-testid={testId}>
      <summary>
        <ChevronRight size={16} aria-hidden />
        {summary}
      </summary>
      {children}
    </details>
  );
}
