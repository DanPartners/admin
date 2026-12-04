"use client";

import { useEffect, useRef } from "react";

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "ink" | "accent" | "line" | "danger" };

export function Button({ variant = "line", className = "", ...props }: ButtonProps) {
  const look = {
    ink: "bg-ink text-paper hover:bg-ink/90",
    accent: "bg-accent text-on-accent hover:bg-accent-deep",
    line: "border border-rule bg-paper-raised text-ink hover:bg-paper-deep",
    danger: "border border-accent text-accent hover:bg-accent hover:text-on-accent",
  }[variant];
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 px-4 font-display text-sm font-medium disabled:cursor-not-allowed disabled:opacity-40 ${look} ${className}`}
    />
  );
}

/** An on or off switch. Pressing it asks `onClick`; the state shown is `on` until the caller changes it. */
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
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${on ? "bg-ok" : "bg-paper-deep"}`}
    >
      <span className={`inline-block size-5 rounded-full bg-paper-raised shadow transition-transform ${on ? "translate-x-5.5" : "translate-x-0.5"}`} />
    </button>
  );
}

export function PageTitle({ title, lede }: { title: string; lede?: string }) {
  return (
    <header className="mb-6">
      <h1 className="font-display text-3xl font-medium">{title}</h1>
      {lede ? <p className="mt-1 max-w-3xl text-ink-soft">{lede}</p> : null}
    </header>
  );
}

const STATE_LOOK: Record<string, string> = {
  ok: "border-ok text-ok",
  good: "border-ok text-ok",
  off: "border-rule text-ink-soft",
  quiet: "border-rule text-ink-soft",
  down: "border-accent text-accent",
  bad: "border-accent text-accent",
  warn: "border-warn text-warn",
};

/** A small word in a box: "ok", "active", "taking orders". `tone` picks the colour. */
export function Pill({ tone, children, testId }: { tone: keyof typeof STATE_LOOK | string; children: React.ReactNode; testId?: string }) {
  return (
    <span className={`inline-block border px-1.5 py-0.5 text-xs font-medium tracking-wide uppercase ${STATE_LOOK[tone] ?? STATE_LOOK.quiet}`} data-testid={testId} data-tone={tone}>
      {children}
    </span>
  );
}

export function Problem({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p className="my-3 border-l-4 border-accent bg-paper-raised px-3 py-2 text-sm" role="alert" data-testid="problem">
      {children}
    </p>
  );
}

/** A modal dialog, open while `open` is true. Escape or the backdrop closes it. */
export function Dialog({ open, title, onClose, children, testId }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode; testId?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="m-auto w-[min(34rem,calc(100%-2rem))] border border-rule bg-paper p-0 text-ink"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      aria-label={title}
      data-testid={testId}
    >
      <div className="space-y-4 p-5">
        <h2 className="font-display text-xl font-medium">{title}</h2>
        {children}
      </div>
    </dialog>
  );
}
