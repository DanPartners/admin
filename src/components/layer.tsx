"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode, type RefObject, type SyntheticEvent } from "react";
import { createPortal } from "react-dom";
import { backStep } from "@/lib/back-step";
import { dropSecondPress, isHasty, isSecondPress } from "@/lib/double-press";
import { rememberFocus } from "@/lib/focus-back";
import { PHONE } from "@/lib/frame";
import { placeMenu, pullCloses } from "@/lib/layers";
import { useLayerLinks } from "./use-layer-links";

type Props = {
  open: boolean;
  onClose: () => void;
  /**
   * On a phone each of them is a sheet from the foot of the screen, and the
   * `search` and a `side` are all of the screen. On a wider screen a `sheet`
   * still is one, a `menu` opens under its button, a `question` stands in the
   * middle, and a `side` comes in from the right.
   */
  kind: "question" | "menu" | "sheet" | "side" | "search";
  role?: "alertdialog";
  /** What it is, when no heading in it says so. */
  label?: string;
  labelledBy?: string;
  describedBy?: string;
  /** The button that a menu opens under. */
  from?: RefObject<HTMLElement | null>;
  /** It opened by itself and at no press, so Dan may just be pressing something on the page. */
  byItself?: boolean;
  testId?: string;
  /** `data-autofocus` marks what gets the focus. Else it is the first button. */
  children: ReactNode;
};

/** They do not come from the foot of a phone, so nothing pulls them down. */
const WITHOUT_GRIP: readonly Props["kind"][] = ["search", "side"];

/** Long enough for the styles to take it away (src/app/layers.css). */
export const LEAVE_MS = 260;

/** The Enter that opened a question is not the answer to it, nor is a second one this soon. */
const KEY_MS = 500;

/**
 * What lies over the page and has to be answered or closed first. The browser's
 * own dialog keeps the focus in it and the page behind it out of reach. Escape,
 * a press outside it, a pull downwards and Back all close it.
 */
export function Layer({ open, onClose, kind, role, label, labelledBy, describedBy, from, byItself = false, testId, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const pressedOutside = useRef(false);
  const openedAt = useRef(0);
  const pressedAt = useRef(0);
  const close = useEffectEvent(onClose);
  const onLink = useLayerLinks(onClose);
  /** It holds what was typed, or what is shown only once. So Back closes it first at every width, and a hasty Enter does not answer it. */
  const holds = kind === "question" || kind === "side";
  /** Goes up each time the browser has closed it by itself. */
  const [shut, setShut] = useState(0);

  // What is in it stays while it leaves.
  const [drawn, setDrawn] = useState(open);
  if (open && !drawn) setDrawn(true);
  useEffect(() => {
    if (open || !drawn) return;
    const timer = window.setTimeout(() => setDrawn(false), LEAVE_MS);
    return () => window.clearTimeout(timer);
  }, [open, drawn]);

  useLayoutEffect(() => {
    const box = dialog.current;
    if (!open || !box) return;
    const giveBack = rememberFocus(box);
    openedAt.current = performance.now();
    box.showModal();
    // In a low window the buttons of a question are further down: it is read from its top all the same.
    box.querySelector<HTMLElement>("[data-autofocus]")?.focus({ preventScroll: kind === "question" });
    const gone = holds || window.matchMedia(PHONE).matches ? backStep.cover(() => close()) : null;
    return () => {
      gone?.();
      box.close();
      giveBack();
      dropSecondPress(pressedAt.current);
    };
  }, [open, kind, holds]);

  // Whoever opened it may keep it open, to ask something first. A browser that
  // closed it all the same, as on a second Escape, then has to show it again.
  useLayoutEffect(() => {
    const box = dialog.current;
    if (shut > 0 && open && box && !box.open) box.showModal();
  }, [shut, open]);

  useLayoutEffect(() => {
    if (!open || !from) return;
    function place() {
      const button = from?.current?.getBoundingClientRect();
      const menu = panel.current;
      if (!button || !menu) return;
      const { left, top } = placeMenu(button, { width: menu.offsetWidth, height: menu.offsetHeight }, { width: document.documentElement.clientWidth, height: window.innerHeight });
      menu.style.setProperty("--left", `${left}px`);
      menu.style.setProperty("--top", `${top}px`);
    }
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open, from]);

  if (!drawn) return null;

  // On the page itself, and not where it is asked for: nothing there can cut it
  // off, and it does not take that place's text size and colours.
  return createPortal(
    <dialog
      ref={dialog}
      className={`layer is-${kind}`}
      role={role}
      aria-label={label}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      data-testid={testId}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        // It closes whatever we say, and `onClose` below hears of that.
        if (!event.cancelable) return;
        event.preventDefault();
        onClose();
      }}
      onClose={(event) => {
        // Closed by the browser and not by us, as Android's Back can do.
        if (event.target !== event.currentTarget) return;
        if (!open || event.currentTarget.open) return;
        onClose();
        setShut((count) => count + 1);
      }}
      onPointerDown={(event) => {
        pressedOutside.current = event.target === event.currentTarget;
      }}
      onClickCapture={(event) => {
        // Enter has no `detail`. In Search it can be quick: Ctrl K and then Enter.
        const isPress = event.detail > 0;
        const byMouse = (event.nativeEvent as PointerEvent["nativeEvent"]).pointerType === "mouse";
        const isStray = isPress
          ? byItself
            ? isHasty(event, openedAt.current)
            : isSecondPress(event, openedAt.current, byMouse)
          : holds && event.timeStamp - openedAt.current < KEY_MS;
        if (!isStray) {
          if (isPress) pressedAt.current = event.timeStamp;
          return onLink(event);
        }
        event.preventDefault();
        event.stopPropagation();
      }}
      onClick={(event) => {
        event.stopPropagation();
        // Not for a press that began on some words in it and ended out here.
        const outside = event.target === event.currentTarget;
        if (outside && pressedOutside.current) onClose();
      }}
      onKeyDownCapture={(event) => {
        // Held down, it would go on pressing whatever comes next.
        if (holds && event.key === "Enter" && event.repeat && !(event.target instanceof HTMLTextAreaElement)) event.preventDefault();
      }}
      onKeyDown={keepInside}
      onSubmit={keepInside}
    >
      <div ref={panel} className="layer-panel">
        {WITHOUT_GRIP.includes(kind) ? null : <Grip onClose={onClose} />}
        {children}
      </div>
    </dialog>,
    document.body,
  );
}

/** In React a layer is still a part of the row or the form that asked for it. */
function keepInside(event: SyntheticEvent) {
  event.stopPropagation();
}

/** On a phone: the small bar at the top of a sheet, to pull it down with. */
function Grip({ onClose }: { onClose: () => void }) {
  const start = useRef<{ y: number; at: number } | null>(null);

  function end(event: PointerEvent<HTMLElement>, canClose: boolean) {
    const from = start.current;
    if (!from) return;
    start.current = null;
    holdSheet(event.currentTarget, null);
    const pulled = event.clientY - from.y;
    if (canClose && pullCloses(pulled, event.timeStamp - from.at)) onClose();
  }

  return (
    <div
      className="layer-grip"
      aria-hidden
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        start.current = { y: event.clientY, at: event.timeStamp };
      }}
      onPointerMove={(event) => {
        const from = start.current;
        if (from) holdSheet(event.currentTarget, event.clientY - from.y);
      }}
      onPointerUp={(event) => end(event, true)}
      onPointerCancel={(event) => end(event, false)}
    />
  );
}

/** Where the finger has pulled the sheet to, or null once it has let go. */
function holdSheet(grip: HTMLElement, pulled: number | null) {
  const sheet = grip.parentElement;
  if (!sheet) return;
  sheet.style.translate = pulled === null ? "" : `0 ${Math.max(0, pulled)}px`;
  // Held, it has to be where the finger is, and not on its way there.
  sheet.toggleAttribute("data-held", pulled !== null);
}
