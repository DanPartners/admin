import type { ReactNode, Ref } from "react";

/**
 * A part of a page: its name, and under it rows, facts or words, which each
 * bring their own space (src/app/cards.css).
 */
export function Card({
  title,
  beside,
  after,
  warn = false,
  ref,
  testId,
  children,
}: {
  /** Undefined for a card whose first line says it all. */
  title?: ReactNode;
  /** At the right end of the name: a small button, a number, a choice. */
  beside?: ReactNode;
  /** Right after the name: its count, a tag. */
  after?: ReactNode;
  /** It waits for Dan: an amber head. */
  warn?: boolean;
  /** For a card that something else on the page leads to: it can then take the focus. */
  ref?: Ref<HTMLElement>;
  testId?: string;
  children?: ReactNode;
}) {
  return (
    <section ref={ref} tabIndex={ref ? -1 : undefined} className={warn ? "card is-warn" : "card"} data-testid={testId}>
      {title || beside || after ? (
        <div className="card-head">
          {title ? <h2>{title}</h2> : null}
          {after ? <div className="card-after">{after}</div> : null}
          {beside ? <div className="card-beside">{beside}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** Grey bars where rows will be, as high as what they stand for, so nothing jumps when it comes. */
export function Bones({ rows = 3 }: { rows?: number }) {
  return (
    <div className="bones" aria-busy="true">
      <span className="sr-only" role="status">
        Loading…
      </span>
      {Array.from({ length: rows }, (_, row) => (
        <span key={row} aria-hidden />
      ))}
    </div>
  );
}
