"use client";

import { ListTodo } from "lucide-react";
import { useRef, useState } from "react";
import { shortDay } from "@/lib/format";
import { leftWords, readLeftToDo, saveLeftToDo, type LeftToDo } from "@/lib/left-to-do";
import { SHOPS } from "@/lib/questions";
import { Button } from "./ui";
import { useAnswer } from "./use-answer";
import { useFocusAfter } from "./use-focus-after";

/**
 * What Dan still has to do by hand after a shop was removed for good, over the
 * list until he closes it (DAN-227). The shop is gone, so no page can say it.
 */
export function ShopsLeftToDo() {
  // A shop can be gone while this page is open: then the list is read again, and so is this.
  const { readAt } = useAnswer(SHOPS);
  const [kept, setKept] = useState(() => ({ readAt, left: readLeftToDo() }));
  if (kept.readAt !== readAt) setKept({ readAt, left: readLeftToDo() });
  if (kept.left.length === 0) return null;

  function close(done: LeftToDo) {
    const left = readLeftToDo().filter((one) => one.shop !== done.shop || one.at !== done.at);
    saveLeftToDo(left);
    setKept({ readAt, left });
  }

  return (
    <ul className="stack" data-testid="left-to-do">
      {kept.left.map((left) => (
        <Left key={`${left.shop} ${left.at}`} left={left} onDone={() => close(left)} />
      ))}
    </ul>
  );
}

function Left({ left, onDone }: { left: LeftToDo; onDone: () => void }) {
  const words = useRef<HTMLDivElement>(null);
  useFocusAfter(words, "li");
  return (
    <li className="page-note">
      <ListTodo size={18} aria-hidden />
      <div ref={words}>
        <h2>Left to do by hand for {left.shop}</h2>
        <p>You removed it for good on {shortDay(left.at)}.</p>
        <ul className="list-disc pl-5">
          {leftWords(left).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <Button size="sm" className="mt-1 justify-self-start" onClick={onDone}>
          Done<span className="sr-only">, {left.shop}</span>
        </Button>
      </div>
    </li>
  );
}
