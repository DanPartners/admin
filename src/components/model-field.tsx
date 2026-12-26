"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { ModelList } from "@/lib/ai/assistant";
import { SelectField, TextField } from "./ui";

/** The cloud's own limit for a key's default model. */
const LONGEST = 80;
/** Stands for "Type a model's id…". No model is called that. */
const TYPED = " ";

type Props = {
  label: string;
  hideLabel?: boolean;
  problem?: string | null;
  /** What the key can use, as its provider lists it. Undefined until it has been asked for. */
  list: ModelList | undefined;
  value: string;
  /** What stands there while none is picked. */
  none: string;
  readOnly?: boolean;
  onPick: (model: string) => void;
  /** Reads the list again. */
  onAgain: () => void;
};

/** A model from the provider's own list, or one whose id Dan types: a new model may not be on the list yet, and the list can fail. */
export function ModelField({ label, hideLabel, problem, list, value, none, readOnly, onPick, onAgain }: Props) {
  const [isTyping, setIsTyping] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const hasFocus = useRef(false);
  const failed = list?.state === "failed" ? list.problem : null;
  const isText = isTyping || failed !== null;

  // The choice and the field take each other's place, and the focus goes along.
  useLayoutEffect(() => {
    if (hasFocus.current) box.current?.querySelector<HTMLElement>("select, input")?.focus({ preventScroll: true });
  }, [isText]);

  const shared = { label, hideLabel, problem, name: "model", value, "data-testid": "model" };
  const choices = list?.state === "ready" ? list.choices : [];
  return (
    <div ref={box} onFocus={() => (hasFocus.current = true)} onBlur={() => (hasFocus.current = false)}>
      {isText ? (
        <TextField
          {...shared}
          mono
          placeholder="The model's id"
          hint={
            <>
              {failed ? `${failed} ` : null}
              <button type="button" className="inline-link" onClick={failed ? onAgain : () => setIsTyping(false)}>
                {failed ? "Read the list again" : "Back to the list"}
              </button>
            </>
          }
          readOnly={readOnly}
          maxLength={LONGEST}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          onChange={(event) => onPick(event.target.value.trim())}
        />
      ) : (
        <SelectField
          {...shared}
          onChange={({ target }) => {
            if (readOnly) return;
            if (target.value === TYPED) setIsTyping(true);
            else onPick(target.value);
          }}
        >
          <option value="">{list?.state === "ready" ? none : "Reading the models…"}</option>
          {value && !choices.some(({ id }) => id === value) ? <option value={value}>{value}</option> : null}
          {choices.map((choice) => (
            <option key={choice.id} value={choice.id}>
              {choice.label}
            </option>
          ))}
          <option value={TYPED}>Type a model&apos;s id…</option>
        </SelectField>
      )}
    </div>
  );
}
