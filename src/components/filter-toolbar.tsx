"use client";

import { ChevronDown, SlidersHorizontal, X } from "lucide-react";
import { useRef, useState, type MouseEvent, type ReactNode } from "react";
import { ChoiceMenu, type Choice } from "./choice-menu";
import { Layer } from "./layer";
import { SearchField } from "./search-field";
import { Button, SelectField } from "./ui";

export type Filter = {
  /** What it filters by: "State". */
  name: string;
  /** What is chosen. "" is any. */
  value: string;
  options: readonly Choice[];
  onChoose: (value: string) => void;
  /** Always one of them, such as the days that are counted: it is a setting, and never off. */
  always?: boolean;
};

const ANY: Choice = { value: "", label: "Any" };

const isOn = (filter: Filter) => !filter.always && filter.value !== "";
const wordsOf = (filter: Filter) => filter.options.find((option) => option.value === filter.value)?.label ?? filter.name;

/**
 * What a list shows: a field, and filters that apply as they are chosen. They
 * are in the page's address, so Back undoes one and a link from Home sets them.
 *
 * Where there is room each filter is a button. Where there is not, they are all
 * in one sheet behind one round button, and small tags say which are on
 * (src/app/controls.css).
 */
export function FilterToolbar({
  label,
  search,
  filters,
  result,
  onClear,
  children,
}: {
  /** What is filtered here, for a screen reader. */
  label: string;
  search: { label: string; text: string; onText: (text: string) => void; testId?: string };
  filters: readonly Filter[];
  /** On the button of the sheet: "Show 5 shops". */
  result: string;
  /** Takes all of them off, the typed words too. */
  onClear: () => void;
  /** On a line of its own under the field. */
  children?: ReactNode;
}) {
  const [sheet, setSheet] = useState(false);
  const searchField = useRef<HTMLInputElement>(null);
  const sheetButton = useRef<HTMLButtonElement>(null);
  const on = filters.filter(isOn);

  /** The button goes with what it clears. With keys the focus needs a place. */
  function clear(event: MouseEvent, next: HTMLElement | null) {
    onClear();
    if (event.detail === 0) next?.focus();
  }

  return (
    <div className="filters" role="group" aria-label={label}>
      <div className="filter-bar">
        <SearchField ref={searchField} {...search} />
        <div className="chips">
          {filters.map((filter) => (
            <FilterChip key={filter.name} filter={filter} searchField={searchField} />
          ))}
          {on.length > 0 ? (
            <button type="button" className="link-button chips-clear" onClick={(event) => clear(event, searchField.current)}>
              Clear
            </button>
          ) : null}
        </div>
        <button
          ref={sheetButton}
          type="button"
          className="round filters-open"
          aria-haspopup="dialog"
          aria-expanded={sheet}
          aria-label={on.length > 0 ? `Filters, ${on.length} on` : "Filters"}
          onClick={() => setSheet(true)}
          data-testid="open-filters"
        >
          <SlidersHorizontal size={18} aria-hidden />
          {on.length > 0 ? (
            <span className="round-count" aria-hidden>
              {on.length}
            </span>
          ) : null}
        </button>
      </div>
      {children}
      {on.length > 0 ? (
        <div className="filter-tags">
          {on.map((filter) => (
            <button
              key={filter.name}
              type="button"
              className="filter-tag"
              aria-label={`Take off ${wordsOf(filter)}`}
              onClick={(event) => {
                filter.onChoose("");
                if (event.detail === 0) sheetButton.current?.focus();
              }}
            >
              <span className="chip-words">{wordsOf(filter)}</span>
              <X size={14} aria-hidden />
            </button>
          ))}
          <button type="button" className="link-button chips-clear" onClick={(event) => clear(event, sheetButton.current)}>
            Clear
          </button>
        </div>
      ) : null}
      <Layer open={sheet} onClose={() => setSheet(false)} kind="sheet" label="Filters" testId="filters">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setSheet(false);
          }}
        >
          <h2 tabIndex={-1} data-autofocus>
            Filters
          </h2>
          <div className="filter-fields">
            {filters.map((filter) => (
              <SelectField key={filter.name} label={filter.name} value={filter.value} onChange={(event) => filter.onChoose(event.target.value)}>
                {(filter.always ? filter.options : [ANY, ...filter.options]).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </SelectField>
            ))}
          </div>
          <div className="sheet-foot">
            <Button type="submit" variant="accent">
              {result}
            </Button>
            <Button onClick={onClear}>Clear</Button>
          </div>
        </form>
      </Layer>
    </div>
  );
}

/** One filter as a button. When it is on it says what is on, and has a cross to take that off. */
function FilterChip({ filter, searchField }: { filter: Filter; searchField: { current: HTMLInputElement | null } }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const chosen = isOn(filter);
  const words = filter.always || chosen ? wordsOf(filter) : filter.name;
  return (
    <span className={chosen ? "chip is-on" : "chip"} data-testid="filter" data-filter={filter.name}>
      <button
        ref={button}
        type="button"
        className="chip-main"
        aria-haspopup="dialog"
        aria-expanded={open}
        // What is on says itself. What it is about is then no longer in the words.
        aria-label={words === filter.name ? undefined : `${filter.name}: ${words}`}
        onClick={() => setOpen(true)}
      >
        <span className="chip-words">{words}</span>
        {chosen ? null : <ChevronDown size={15} aria-hidden />}
      </button>
      {chosen ? (
        <button
          type="button"
          className="chip-off"
          aria-label={`Take off ${words}`}
          onClick={(event) => {
            filter.onChoose("");
            // The cross goes with it.
            if (event.detail === 0) (button.current ?? searchField.current)?.focus();
          }}
        >
          <X size={15} aria-hidden />
        </button>
      ) : null}
      <Layer open={open} onClose={() => setOpen(false)} kind="menu" label={filter.name} from={button}>
        <ChoiceMenu
          label={filter.name}
          groups={[
            {
              label: filter.name,
              value: filter.value,
              options: filter.always ? filter.options : [ANY, ...filter.options],
              onChoose: (value) => {
                filter.onChoose(value);
                setOpen(false);
              },
            },
          ]}
        />
      </Layer>
    </span>
  );
}
