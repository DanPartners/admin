"use client";

/** How many there are behind a tab. Null: not known yet. */
export type TabCount = number | "failed" | null;

export type TabsProps<T extends string> = {
  /** What is chosen here, for a screen reader. */
  label: string;
  value: T;
  options: readonly { value: T; label: string; count?: TabCount }[];
  onChoose: (value: T) => void;
  className?: string;
  testId?: string;
};

/** One of a few, side by side: a kind of shop, the days that are counted. */
export function Tabs<T extends string>({ label, value, options, onChoose, className = "", testId }: TabsProps<T>) {
  return (
    <div role="group" aria-label={label} className={`tabs ${options.length > 3 ? "is-many " : ""}${className}`} data-testid={testId}>
      {options.map((option) => (
        <button key={option.value} type="button" className="tab" aria-pressed={option.value === value} data-value={option.value} onClick={() => onChoose(option.value)}>
          <span>{option.label}</span>
          <Count count={option.count ?? null} />
        </button>
      ))}
    </div>
  );
}

/** That number, after the words of its choice. */
function Count({ count }: { count: TabCount }) {
  if (count === null) return null;
  const words = count === "failed" ? "not read" : count.toLocaleString("en-GB");
  return (
    <>
      <span className="tab-count" aria-hidden>
        {count === "failed" ? "-" : words}
      </span>
      <span className="sr-only">, {words}</span>
    </>
  );
}
