"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type MouseEvent } from "react";
import { notices, NOTICE_MS, type Notice } from "@/lib/notices";

/**
 * What was just done, or what failed, one line at a time. The frame has a place
 * for it over the foot of the page, and the Inbox one over its own buttons: the
 * newest place shows it. The place is always there, so a screen reader reads
 * what appears in it.
 */
export function Notices({ className = "toast-region", inert }: { className?: string; /** Under Ask AI, with the rest of the page. */ inert?: boolean }) {
  const [place] = useState(() => Symbol("notices"));
  useEffect(() => notices.claim(place), [place]);
  const notice = useSyncExternalStore(notices.subscribe, notices.read, () => null);
  const holder = useSyncExternalStore(notices.subscribe, notices.holder, () => null);
  return (
    <div className={className} role="status" inert={inert}>
      {notice && holder === place ? <NoticeBar key={notice.id} notice={notice} /> : null}
    </div>
  );
}

const LOOK_MS = 500;

/** Goes away by itself, but not while the pointer or the keyboard is on it. */
function NoticeBar({ notice: { id, text, tone, stays } }: { notice: Notice }) {
  const [held, setHeld] = useState(false);
  /** What had the focus before it came here. */
  const before = useRef<Element | null>(null);
  useEffect(() => {
    if (held || stays) return;
    let left = NOTICE_MS;
    const timer = window.setInterval(() => {
      // Only the time in which Dan can have seen it counts: not in a tab behind another, nor under a form, a question or Ask AI.
      if (document.visibilityState !== "visible" || document.querySelector('dialog[open], [data-asking="over"]')) return;
      left -= LOOK_MS;
      if (left <= 0) notices.clear(id);
    }, LOOK_MS);
    return () => window.clearInterval(timer);
  }, [held, stays, id]);

  function close({ currentTarget }: MouseEvent) {
    const hasFocus = currentTarget === document.activeElement;
    notices.clear(id);
    if (!hasFocus) return;
    const back = before.current?.isConnected ? before.current : document.getElementById("main");
    if (back instanceof HTMLElement) back.focus({ preventScroll: true });
  }

  return (
    <div
      className={tone === "bad" ? "toast is-error" : "toast"}
      data-testid="notice"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={(event) => {
        setHeld(true);
        before.current = event.relatedTarget;
      }}
      onBlur={() => setHeld(false)}
    >
      <p>{text}</p>
      <button type="button" aria-label="Close this message" onClick={close}>
        <X size={18} aria-hidden />
      </button>
    </div>
  );
}
