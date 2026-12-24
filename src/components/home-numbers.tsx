"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { counted, countsAsReal } from "@/lib/format";
import { SHOPS, USAGES } from "@/lib/questions";
import { countShops, NOW_COUNTS, shopsPath, unreadFigures, type ShopSort } from "@/lib/shops-list";
import { figuresOf, PERIODS, periodUnder, readPeriod, savePeriod, type Figures, type PeriodKey } from "@/lib/usage";
import { Card } from "./card";
import { ChoiceMenu } from "./choice-menu";
import { Figure, knownOf } from "./figure";
import { Layer } from "./layer";
import { LoadError } from "./load-error";
import { useAnswer } from "./use-answer";

/** The four figures, and the order the list of shops is put in behind each. */
const FIGURES: { label: string; figure: keyof Figures; sort: ShopSort; testId: string }[] = [
  { label: "Orders", figure: "orders", sort: "orders", testId: "platform-orders" },
  { label: "Sales", figure: "sales", sort: "sales", testId: "platform-sales" },
  { label: "Online share", figure: "online", sort: "online", testId: "platform-online" },
  { label: "Shops with an order", figure: "active", sort: "orders", testId: "platform-active" },
];

/**
 * How all the real shops together are doing, and how many of them need a hand.
 * The shops and their figures are asked for apart: when the figures are late or
 * cannot be read, what needs only the shops is still there.
 */
export function HomeNumbers() {
  const shops = useAnswer(SHOPS);
  const usages = useAnswer(USAGES);
  const [period, setPeriod] = useState(readPeriod);

  const real = shops.data?.filter(countsAsReal);
  const read = real && usages.data ? real.map((shop) => usages.data?.[shop.id]) : null;
  const unread = read ? unreadFigures(read.map((usage) => ({ usage }))) : 0;
  const failed = [shops, usages].filter((one) => one.problem);
  const noShops = real?.length === 0;
  const noFigures = failed.some((one) => one.data === undefined) || (unread > 0 && unread === real?.length);

  function figures(key: PeriodKey): Figures | null | undefined {
    if (noFigures) return null;
    return read ? figuresOf(read, key) : undefined;
  }
  const now = figures(period);
  const under = figures(periodUnder(period));

  function choose(key: PeriodKey) {
    setPeriod(key);
    savePeriod(key);
  }

  return (
    <>
      <Card
        title="How the shops are doing"
        after={<span className="meta">Test and demo shops are left out</span>}
        beside={noShops ? null : <PeriodButton period={period} onChoose={choose} />}
        testId="platform-usage"
      >
        {failed.length > 0 ? (
          <LoadError busy={failed.some((one) => one.busy)} onRetry={() => failed.forEach((one) => one.reload())}>
            {shops.problem ? "The shops" : "The figures"} could not be read{noFigures ? "" : " again"}. {failed[0].problem}
          </LoadError>
        ) : unread > 0 ? (
          <LoadError warn={!noFigures} busy={usages.busy} onRetry={usages.reload}>
            The figures of {counted(unread, "shop")} could not be read{noFigures ? "" : `, so ${unread === 1 ? "it is" : "they are"} not in these numbers`}.
          </LoadError>
        ) : null}
        {noShops ? (
          <p className="card-none">
            No real shop yet. A shop joins with an invite, from{" "}
            <Link href="/people" prefetch={false} className="inline-link">
              People
            </Link>
            .
          </p>
        ) : (
          <>
            <ul className="home-period">
              {FIGURES.map(({ label, figure, sort, testId }) => (
                <li key={label}>
                  <Link href={shopsPath({ period, sort })} prefetch={false}>
                    <span>
                      {label}
                      <ChevronRight size={14} aria-hidden />
                    </span>
                    <strong className="home-value" data-testid={testId}>
                      <Figure value={now && now[figure]} />
                    </strong>
                    <span className="home-today">
                      {labelOf(periodUnder(period))} <Figure value={under && under[figure]} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="card-note">Days are London days. Cancelled orders are left out.</p>
          </>
        )}
      </Card>
      <Card title="Right now" testId="right-now">
        <ul className="home-now">
          {NOW_COUNTS.map(({ label, view, needsFigures }) => (
            <li key={label}>
              <Link href={shopsPath({ ...view, period })} prefetch={false} data-testid="count" data-count={label}>
                <span>
                  {label}
                  <ChevronRight size={14} aria-hidden />
                </span>
                <strong>
                  <Figure value={needsFigures && noFigures ? null : knownOf(shops, (all) => countShops(all, usages.data ?? null, view, needsFigures) ?? undefined)} />
                </strong>
              </Link>
            </li>
          ))}
        </ul>
        <p className="card-note">Suspended shops are not in No order yet, No order for 7 days or Cards not finished.</p>
      </Card>
    </>
  );
}

const labelOf = (period: PeriodKey) => PERIODS.find(({ key }) => key === period)?.label;

/** The days that are counted. It is the first thing Dan may want to change, so it stands beside the title and not in a filter. */
function PeriodButton({ period, onChoose }: { period: PeriodKey; onChoose: (period: PeriodKey) => void }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={button}
        type="button"
        className="chip"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Period: ${labelOf(period)}`}
        onClick={() => setOpen(true)}
        data-testid="period"
      >
        <span className="chip-words">{labelOf(period)}</span>
        <ChevronDown size={15} aria-hidden />
      </button>
      <Layer open={open} onClose={() => setOpen(false)} kind="menu" label="Period" from={button}>
        <ChoiceMenu
          label="Period"
          groups={[
            {
              label: "Period",
              value: period,
              options: PERIODS.map(({ key, label }) => ({ value: key, label })),
              onChoose: (value) => {
                const chosen = PERIODS.find(({ key }) => key === value);
                if (chosen) onChoose(chosen.key);
                setOpen(false);
              },
            },
          ]}
        />
      </Layer>
    </>
  );
}
