"use client";

import { Check } from "lucide-react";
import { moveInMenu } from "@/lib/menu-keys";

export type Choice = { value: string; label: string; /** How many there are of it, when that is known. */ count?: number };

export type ChoiceGroup = {
  label: string;
  value: string;
  options: readonly Choice[];
  onChoose: (value: string) => void;
};

/** What is in a `Layer` of the kind `menu`: one choice from each group. */
export function ChoiceMenu({ label, groups, note }: { label: string; groups: readonly ChoiceGroup[]; /** A line under the choices. */ note?: string }) {
  // One stop for Tab: what is chosen. The arrow keys go from row to row.
  const [first] = groups;
  const start = first?.options.some((option) => option.value === first.value) ? first.value : first?.options[0]?.value;
  return (
    <>
      <div role="menu" aria-label={label} onKeyDown={(event) => moveInMenu(event, "[role=menuitemradio]")}>
        {groups.map((group, index) => (
          <div key={group.label} role="group" aria-label={group.label} className="layer-group">
            <p className="layer-name" aria-hidden>
              {group.label}
            </p>
            {group.options.map((option) => {
              const isChosen = option.value === group.value;
              const isStart = index === 0 && option.value === start;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isChosen}
                  tabIndex={isStart ? 0 : -1}
                  data-autofocus={isStart || undefined}
                  data-value={option.value}
                  className="layer-row"
                  onClick={() => group.onChoose(option.value)}
                >
                  <span className="layer-row-words">{option.label}</span>
                  {option.count === undefined ? null : <span className="layer-row-count">{option.count.toLocaleString("en-GB")}</span>}
                  {isChosen ? <Check size={16} aria-hidden /> : null}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      {note ? <p className="layer-note">{note}</p> : null}
    </>
  );
}
