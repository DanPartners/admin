"use client";

import { Search, X } from "lucide-react";
import type { FormEvent, RefObject } from "react";

/** The field over a list: it finds as Dan types. What is typed is never in the address. */
export function SearchField({
  ref,
  label,
  text,
  onText,
  testId,
}: {
  ref: RefObject<HTMLInputElement | null>;
  /** What can be typed: "Name, address, email, domain or id". */
  label: string;
  text: string;
  onText: (text: string) => void;
  testId?: string;
}) {
  function onSubmit(event: FormEvent) {
    event.preventDefault();
    // The keyboard of a phone lies over what was found.
    if (window.matchMedia("(pointer: coarse)").matches) ref.current?.blur();
  }

  return (
    <form className="search-field" role="search" onSubmit={onSubmit}>
      <Search size={18} aria-hidden />
      <input
        ref={ref}
        type="search"
        aria-label={label}
        placeholder={label}
        enterKeyHint="search"
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        value={text}
        onChange={(event) => onText(event.target.value)}
        data-testid={testId}
      />
      {text ? (
        <button
          type="button"
          aria-label="Empty the search"
          onClick={() => {
            onText("");
            ref.current?.focus();
          }}
        >
          <X size={16} aria-hidden />
        </button>
      ) : null}
    </form>
  );
}
