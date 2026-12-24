"use client";

import { Search, Store } from "lucide-react";
import Link from "next/link";
import { useId, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { initials } from "@/lib/initials";
import { nextRow, type Hit } from "@/lib/search";
import { LoadError } from "./load-error";

/** What was found of one kind. */
export type HitGroup = { name: string; hits: readonly Hit[] };

/** Part of what is searched could not be read. */
export type FindProblem = { text: string; busy: boolean; retry: () => void };

/**
 * A field, and under it what was found for it. The focus stays in the field: the
 * arrows move the mark, and Enter takes the row that has it. It fills a `Layer`
 * of the kind `search`.
 */
export function FindBox({
  label,
  placeholder,
  text,
  onText,
  groups,
  loading,
  problem,
  onPick,
  onClose,
}: {
  /** What the field searches, for a screen reader. */
  label: string;
  placeholder: string;
  text: string;
  onText: (text: string) => void;
  groups: readonly HitGroup[];
  /** Not all of it has been read yet, so something can be missing. */
  loading: boolean;
  problem: FindProblem | null;
  /** For a hit that has no page to open. The others are links. */
  onPick: (hit: Hit) => void;
  onClose: () => void;
}) {
  /** The address of the marked row. The rows can move while someone types. */
  const [marked, setMarked] = useState<string | null>(null);
  const id = useId();
  const wanted = text.trim();

  const shown = groups.filter((group) => group.hits.length > 0);
  const rows = shown.flatMap((group) => group.hits);
  const at = Math.max(
    0,
    rows.findIndex((hit) => hit.href === marked),
  );
  const rowId = (row: number) => `${id}-row-${row}`;

  function onKeyDown(event: ReactKeyboardEvent) {
    // Enter also ends a word being written in Chinese.
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = nextRow(at, rows.length, event.key);
      setMarked(rows[next]?.href ?? null);
      document.getElementById(rowId(next))?.scrollIntoView({ block: "nearest" });
    }
    if (event.key === "Enter") {
      event.preventDefault();
      document.getElementById(rowId(at))?.click();
    }
  }

  return (
    <>
      <div className="find-field">
        <Search size={18} aria-hidden />
        <input
          type="text"
          className="find-input"
          role="combobox"
          aria-label={label}
          aria-autocomplete="list"
          aria-expanded={rows.length > 0}
          aria-controls={`${id}-rows`}
          aria-activedescendant={rows.length > 0 ? rowId(at) : undefined}
          placeholder={placeholder}
          enterKeyHint="go"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          data-autofocus
          data-testid="search-text"
          value={text}
          onChange={(event) => {
            onText(event.target.value);
            setMarked(null);
          }}
          onKeyDown={onKeyDown}
        />
        <button type="button" className="find-cancel" onClick={onClose}>
          Cancel
        </button>
      </div>
      <div className="find-results">
        <div id={`${id}-rows`} role="listbox" aria-label="Results">
          {shown.map((group) => (
            <div key={group.name} role="group" aria-label={group.name} className="find-group">
              <p className="find-name" aria-hidden>
                {group.name}
              </p>
              {group.hits.map((hit) => {
                const row = rows.indexOf(hit);
                return <HitRow key={hit.href} id={rowId(row)} hit={hit} marked={row === at} onMark={() => setMarked(hit.href)} onPick={() => onPick(hit)} />;
              })}
            </div>
          ))}
        </div>
        {loading && wanted ? <p className="find-none">Searching…</p> : null}
        {rows.length === 0 && wanted && !loading ? (
          <p className="find-none" data-testid="search-none">
            Nothing matches “{wanted}”.
          </p>
        ) : null}
        {problem ? (
          <LoadError busy={problem.busy} onRetry={problem.retry} testId="search-problem">
            {problem.text}
          </LoadError>
        ) : null}
        <p className="sr-only" role="status">
          {wanted === "" || loading ? "" : countWords(rows.length)}
        </p>
      </div>
    </>
  );
}

function countWords(count: number): string {
  if (count === 0) return "No results";
  return count === 1 ? "1 result" : `${count} results`;
}

/** A real link, so it can also be opened in a new tab. Or a button, for what has no page. The field keeps the focus. */
function HitRow({ id, hit, marked, onMark, onPick }: { id: string; hit: Hit; marked: boolean; onMark: () => void; onPick: () => void }) {
  const row = {
    id,
    role: "option",
    "aria-selected": marked,
    tabIndex: -1,
    className: "find-row",
    onPointerMove: marked ? undefined : onMark,
    "data-testid": "search-hit",
    "data-kind": hit.kind,
  };
  const inIt = (
    <>
      <HitIcon hit={hit} />
      <span className="find-words">
        <span>{hit.title}</span>
        {hit.detail ? <span className="meta">{hit.detail}</span> : null}
      </span>
      {hit.mark ? (
        <span className="find-mark" data-tone={hit.mark.tone}>
          {hit.mark.text}
        </span>
      ) : null}
    </>
  );
  return hit.kind === "invite" ? (
    <button {...row} type="button" onClick={onPick}>
      {inIt}
    </button>
  ) : (
    <Link {...row} href={hit.href} prefetch={false}>
      {inIt}
    </Link>
  );
}

function HitIcon({ hit }: { hit: Hit }) {
  if (hit.kind === "person") {
    return (
      <span className="avatar" aria-hidden>
        {initials(hit.title)}
      </span>
    );
  }
  const Icon = hit.icon ?? Store;
  return (
    <span className="find-icon">
      <Icon size={18} aria-hidden />
    </span>
  );
}
