"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Shown } from "@/lib/action";
import { problemOf } from "@/lib/answers";
import type { NewTestShop } from "@/lib/api";
import { backStep } from "@/lib/back-step";
import { listMemory } from "@/lib/list-memory";
import { filledIn, isTyped, missingIn, NEW_SHOP, refusedField, refusedWords, type NewShopForm, type NewShopProblem } from "@/lib/new-shop";
import { notices } from "@/lib/notices";
import { DEMOS } from "@/lib/questions";
import { shopPath } from "@/lib/shop";
import { useAdmin } from "./admin-context";
import { useAnswer } from "./use-answer";

/** What came of it: the line for Dan, and a password link that the cloud could not email. */
type Made = { shop: { id: string; addressName: string | null }; say: string; link?: Shown };

export type NewShop = Pick<ReturnType<typeof useNewShop>, "input" | "demos" | "change" | "wrongIn">;

/**
 * A form that makes a shop from a demo, and then leads to that shop's page. A
 * password link that is shown only once comes first, and the page after it.
 * Closed while the cloud was at work, the form comes back if that failed; when
 * it did not, Dan is told and stays where he is.
 */
export function useNewShop<Sent>(
  /** What is sent, or null while something is left out. */
  ready: (input: NewTestShop) => Sent | null,
  make: (token: string, sent: Sent) => Promise<Made>,
) {
  const { act, actions } = useAdmin();
  const router = useRouter();
  const demos = useAnswer(DEMOS);
  const [form, setForm] = useState(NEW_SHOP);
  const [open, setOpen] = useState(true);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<{ problem: NewShopProblem; input: NewTestShop } | null>(null);
  /** Is it still in front of Dan as the cloud answers? */
  const isOpen = useRef(true);
  const isHere = useRef(true);
  const untold = useRef<(() => void) | null>(null);

  const input = filledIn(form, demos.data);
  // What is wrong with a field is about what was in it. It goes once that has changed.
  const field = refused?.problem.field ?? null;
  const problem = refused && (field === null || refused.input[field] === input[field]) ? refused.problem : null;

  useEffect(() => {
    isHere.current = true;
    return () => {
      isHere.current = false;
      untold.current?.();
      untold.current = null;
    };
  }, []);

  function show(isShown: boolean) {
    isOpen.current = isShown;
    setOpen(isShown);
  }

  async function submit() {
    const sent = ready(input);
    setRefused(sent ? null : { problem: missingIn(input), input });
    if (!sent) return;
    setBusy(true);
    try {
      const { shop, say, link } = await act((token) => make(token, sent));
      const isWatched = isHere.current && isOpen.current;
      if (isWatched) listMemory.open("/shops", shop.id);
      if (link) {
        show(false);
        return actions.show("new-shop-link", link, isWatched ? shopPath(shop) : null);
      }
      const tell = () => notices.say(say);
      if (!isWatched) return tell();
      untold.current = tell;
      // The form holds a step of the browser's history: the page takes its place.
      if (backStep.follow()) router.replace(shopPath(shop));
      else router.push(shopPath(shop));
    } catch (error) {
      const { problem: said, code } = problemOf(error);
      const text = refusedWords(code, said);
      if (!isHere.current) return notices.say(`${input.name.trim()} was not made. ${text}`, { tone: "bad" });
      setRefused({ problem: { text, field: refusedField(code) }, input });
      setBusy(false);
      show(true);
    }
  }

  return {
    input,
    demos,
    change: (next: Partial<NewShopForm>) => setForm((now) => ({ ...now, ...next })),
    /** What is wrong with one field, to stand under it. */
    wrongIn: (name: keyof NewTestShop) => (problem?.field === name ? problem.text : null),
    /** For the `SideSheet` that it is in. */
    sheet: {
      open,
      isDirty: isTyped(form),
      busy,
      problem,
      onSubmit: () => void submit(),
      onClose() {
        show(false);
        // It is made, and its page is on the way.
        untold.current?.();
        untold.current = null;
      },
    },
  };
}
