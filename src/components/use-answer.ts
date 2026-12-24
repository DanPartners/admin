"use client";

import { useCallback, useEffect, useEffectEvent, useSyncExternalStore } from "react";
import { NOTHING, type Known, type Question } from "@/lib/answers";
import { useAdmin } from "./admin-context";

/**
 * What the cloud answered to one of the questions in src/lib/questions.ts. It
 * is asked as the page opens, again after every action, and again when Dan
 * comes back to the app. Null asks nothing: something else has to be known first.
 */
export function useAnswer<T>(question: Question<T> | null): Known<T> & { reload: () => void } {
  const { answers } = useAdmin();
  const subscribe = useCallback((changed: () => void) => (question ? answers.subscribe(question, changed) : () => {}), [answers, question]);
  const known = useSyncExternalStore<Known<T>>(
    subscribe,
    () => (question ? answers.read(question) : NOTHING),
    () => NOTHING,
  );
  const reload = useCallback(() => {
    if (question) void answers.ask(question);
  }, [answers, question]);
  return { ...known, reload };
}

/** Does it again and again while the page is in front and nothing lies over it: a shop's facts, while its owner is on the phone. */
export function useEvery(ms: number, run: () => void, on = true) {
  const again = useEffectEvent(run);
  useEffect(() => {
    if (!on) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible" && !document.querySelector("dialog[open]")) again();
    }, ms);
    return () => window.clearInterval(timer);
  }, [ms, on]);
}
