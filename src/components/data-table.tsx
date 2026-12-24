"use client";

import { ArrowDown, ArrowUp, ChevronDown, type LucideIcon } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { ChoiceMenu } from "./choice-menu";
import { Layer } from "./layer";

type Dir = "asc" | "desc";
export type Order<S extends string> = { sort: S; dir: Dir };

export type DataColumn<T, S extends string = string> = {
  /** Names its cells for the styles too: `col-state`. */
  key: string;
  header: string;
  sortKey?: S;
  /** Which way it starts. Days and numbers start with the highest. */
  firstDir?: Dir;
  /** For the heading and the cells: `is-number`, `is-extra`, `in-table` (src/app/lists.css). */
  className?: string;
  render: (row: T) => ReactNode;
};

/**
 * A list in one of three shapes, by its own width: a table with every column, a
 * table with the main ones, or rows of two lines. It is one table in all three,
 * and the styles move its cells (src/app/lists.css). A cell can have some words
 * for one shape only: `in-table`, `in-rows`.
 *
 * The styles lay it out as a grid, and some browsers then no longer say that it
 * is a table. So each part says it itself, with `role`.
 *
 * What could not be read is said over it by the page (`LoadError`).
 */
export function DataTable<T, S extends string = string>({
  name,
  label,
  rows,
  columns,
  rowKey,
  rowProps,
  order,
  orders,
  onOrder,
  count,
  isOld = false,
  empty,
  openedKey,
  total,
  footer,
  testId,
}: {
  /** Which list it is for the styles: they hold the widths of its columns. */
  name: "shops" | "people" | "demos";
  label: string;
  /** Undefined until the first answer. */
  rows: readonly T[] | undefined;
  columns: readonly DataColumn<T, S>[];
  rowKey: (row: T) => string;
  /** For the browser tests: `data-testid`, `data-shop`. */
  rowProps?: (row: T) => Record<`data-${string}`, string | undefined>;
  order: Order<S>;
  /** The orders with a name: all of them, for the shape that has no headings and for what has no column. */
  orders: readonly (Order<S> & { label: string })[];
  onOrder: (next: Order<S>) => void;
  /** "10 shops", over the rows. */
  count: string;
  /** The rows are from before something Dan did. */
  isOld?: boolean;
  empty: { icon: LucideIcon; words: ReactNode; action?: ReactNode };
  /** The row that was opened last. */
  openedKey: string | null;
  /** A last row that adds up what is shown: its cells, by the key of the column. */
  total?: Record<string, ReactNode>;
  footer?: ReactNode;
  testId?: string;
}) {
  if (!rows) return <LoadingRows />;
  return (
    <div className={`data-list is-${name}${isOld ? " is-old" : ""}`} data-testid={testId}>
      <p className="sr-only" role="status">
        {rows.length === 0 ? "" : `${rows.length} shown`}
      </p>
      {rows.length === 0 ? (
        <div className="list-empty" role="status">
          <empty.icon size={24} aria-hidden />
          <p>{empty.words}</p>
          {empty.action}
        </div>
      ) : (
        <>
          <ListTop count={count} order={order} orders={orders} onOrder={onOrder} />
          <table role="table" aria-label={label} className="list-table">
            <thead role="rowgroup">
              <tr role="row">
                {columns.map((column) => (
                  <Heading key={column.key} column={column} order={order} onOrder={onOrder} />
                ))}
              </tr>
            </thead>
            <tbody role="rowgroup">
              {rows.map((row) => {
                const key = rowKey(row);
                return (
                  <tr key={key} role="row" data-opened={key === openedKey || undefined} {...rowProps?.(row)}>
                    {columns.map((column) => (
                      <td key={column.key} role="cell" className={cellClass(column)}>
                        {column.render(row)}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
            {total ? (
              <tfoot role="rowgroup">
                <tr role="row">
                  {columns.map((column) => (
                    <td key={column.key} role="cell" className={cellClass(column)}>
                      {total[column.key]}
                    </td>
                  ))}
                </tr>
              </tfoot>
            ) : null}
          </table>
        </>
      )}
      {footer}
    </div>
  );
}

function cellClass({ key, className }: { key: string; className?: string }): string {
  return className ? `col-${key} ${className}` : `col-${key}`;
}

/** The name of a column. A press puts the list in its order, or turns it round. */
function Heading<T, S extends string>({ column, order, onOrder }: { column: DataColumn<T, S>; order: Order<S>; onOrder: (next: Order<S>) => void }) {
  const { header, sortKey, firstDir = "desc" } = column;
  const isSorted = sortKey !== undefined && sortKey === order.sort;
  const isUp = order.dir === "asc";
  const Arrow = isUp ? ArrowUp : ArrowDown;
  return (
    <th
      role="columnheader"
      scope="col"
      className={cellClass(column)}
      // Its button is not there in the shape of two lines. Its name still is.
      aria-label={header}
      aria-sort={isSorted ? (isUp ? "ascending" : "descending") : undefined}
    >
      {sortKey ? (
        <button type="button" onClick={() => onOrder({ sort: sortKey, dir: isSorted ? (isUp ? "desc" : "asc") : firstDir })}>
          {header}
          {isSorted ? <Arrow size={13} aria-hidden /> : null}
        </button>
      ) : (
        header
      )}
    </th>
  );
}

/** Over the rows: how many there are, and their order. */
function ListTop<S extends string>({ count, order, orders, onOrder }: { count: string; order: Order<S>; orders: readonly (Order<S> & { label: string })[]; onOrder: (next: Order<S>) => void }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const valueOf = ({ sort, dir }: Order<S>) => `${sort} ${dir}`;
  const words = orders.find((one) => valueOf(one) === valueOf(order))?.label ?? "Order";
  return (
    <div className="list-top">
      <p>{count}</p>
      <button ref={button} type="button" className="link-button" aria-haspopup="dialog" aria-expanded={open} aria-label={`Order by: ${words}`} onClick={() => setOpen(true)} data-testid="order-by">
        {words}
        <ChevronDown size={14} aria-hidden />
      </button>
      <Layer open={open} onClose={() => setOpen(false)} kind="menu" label="Order by" from={button} testId="order-by-menu">
        <ChoiceMenu
          label="Order by"
          groups={[
            {
              label: "Order by",
              value: valueOf(order),
              options: orders.map((one) => ({ value: valueOf(one), label: one.label })),
              onChoose: (value) => {
                const next = orders.find((one) => valueOf(one) === value);
                if (next) onOrder({ sort: next.sort, dir: next.dir });
                setOpen(false);
              },
            },
          ]}
        />
      </Layer>
    </div>
  );
}

/** Before the first answer: about as many rows as a phone shows. */
export function LoadingRows() {
  return (
    <div className="data-list" aria-busy="true">
      <p className="sr-only" role="status">
        Loading…
      </p>
      <div className="list-wait" aria-hidden>
        {Array.from({ length: 8 }, (_, row) => (
          <div key={row}>
            <span />
            <span />
          </div>
        ))}
      </div>
    </div>
  );
}
