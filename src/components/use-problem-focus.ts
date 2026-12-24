"use client";

import { useEffect, useRef, type RefObject } from "react";

/** What is wrong in a form, and the field it is about: the `name` of that field. */
export type FormProblem = { text: string; field: string | null };

/** Something is wrong in the form: puts the focus in the field it is about, so Dan is led to it at any size. */
export function useProblemFocus(form: RefObject<HTMLFormElement | null>, problem: FormProblem | null) {
  const said = useRef<FormProblem | null>(null);
  useEffect(() => {
    if (problem === said.current) return;
    said.current = problem;
    // What is about no field stands over all of them: in a long form it can be out of sight.
    if (problem?.field === null) form.current?.querySelector('[role="alert"]')?.scrollIntoView({ block: "center" });
    const field = problem?.field ? form.current?.elements.namedItem(problem.field) : null;
    if (!(field instanceof HTMLElement)) return;
    field.focus({ preventScroll: true });
    field.scrollIntoView({ block: "center" });
  }, [form, problem]);
}
