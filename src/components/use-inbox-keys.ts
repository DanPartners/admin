"use client";

import { useEffect, useEffectEvent, useState, type RefObject } from "react";
import { readLetterKeys, saveLetterKeys } from "@/lib/letter-keys";
import { useMediaQuery } from "./use-media-query";

/**
 * J opens the next item and K the one before, for whoever has a keyboard and has
 * left them on. They only move: no letter ever invites, connects or refuses.
 */
export function useInboxKeys(page: RefObject<HTMLElement | null>, onStep: (by: 1 | -1) => void) {
  const [isOn, setOn] = useState(readLetterKeys);
  const hasKeyboard = useMediaQuery("(any-hover: hover) and (any-pointer: fine)");

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const { target, key } = event;
    const box = page.current;
    if (!isOn || !hasKeyboard || !box || !(target instanceof Element)) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    // Only here: not in the menu, not where something is typed, and not under a question.
    if (!box.contains(target) && !target.contains(box)) return;
    if (target.closest("input, textarea, select") || document.querySelector("dialog[open]")) return;
    const letter = key.toUpperCase();
    if (letter === "J") onStep(1);
    else if (letter === "K") onStep(-1);
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event);
    document.addEventListener("keydown", listen);
    return () => document.removeEventListener("keydown", listen);
  }, []);

  return {
    /** Null where nobody has a keyboard. */
    isOn: hasKeyboard ? isOn : null,
    turn(on: boolean) {
      saveLetterKeys(on);
      setOn(on);
    },
  };
}
