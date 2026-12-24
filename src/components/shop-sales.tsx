import type { Known } from "@/lib/answers";
import { ago, counted, money, when } from "@/lib/format";
import { averagePence, onlineShare, PART_WORDS, periodOf, PERIODS, share, shareText, type PeriodKey, type Split, type Usage, type UsagePeriod } from "@/lib/usage";
import { Bones, Card } from "./card";
import { LoadError } from "./load-error";
import { ReadAt } from "./read-at";
import { Tabs } from "./tabs";

/** The three ways the same sales are split. */
const SPLITS = [
  { part: "bySource", title: "Where the order came from", testId: "usage-source" },
  { part: "byFulfilment", title: "How it is received", testId: "usage-fulfilment" },
  { part: "byPayment", title: "How it is paid", testId: "usage-payment" },
] as const;

/** What a shop sells, in the days Dan picks, and which part of that comes through Dan's own ordering (DAN-60). */
export function ShopSales({
  usage,
  period: chosen,
  onPeriod,
  now,
  isDemo,
}: {
  usage: Known<Usage> & { reload: () => void };
  period: PeriodKey;
  onPeriod: (period: PeriodKey) => void;
  now: number;
  /** Its orders go after two hours, so there is no more to count. */
  isDemo: boolean;
}) {
  const period = periodOf(usage.data, chosen);
  const average = averagePence(period);
  const online = onlineShare(period);
  const fromOnline = period.bySource.find(({ key }) => key === "online")?.orders ?? 0;

  return (
    <Card
      title="Sales"
      beside={<Tabs label="Days" value={chosen} options={PERIODS.map(({ key, label }) => ({ value: key, label }))} onChoose={onPeriod} testId="usage-period" />}
      testId="usage"
    >
      {usage.problem ? (
        <LoadError busy={usage.busy} onRetry={usage.reload}>
          The figures could not be read{usage.data ? " again" : ""}. {usage.problem}
        </LoadError>
      ) : null}
      {usage.data ? (
        <div className="sales">
          <dl className="sales-figures">
            <Total name="Orders" testId="usage-orders" value={period.orders.toLocaleString("en-GB")} />
            <Total name="Sales" testId="usage-sales" value={money(period.salesPence)} />
            <Total
              name="Online, of sales"
              testId="usage-online"
              value={online === null ? "-" : `${online}%`}
              note={period.orders > 0 ? `${fromOnline.toLocaleString("en-GB")} of ${counted(period.orders, "order")}` : undefined}
            />
            <Total name="Average order" testId="usage-average" value={average === null ? "-" : money(average)} />
          </dl>
          {period.orders === 0 ? (
            <p className="card-note" data-testid="usage-none">
              No orders in this period.
            </p>
          ) : (
            <div className="sales-splits">
              {SPLITS.map(({ part, title, testId }) => (
                <SalesSplit key={part} title={title} splits={period[part]} period={period} testId={testId} />
              ))}
            </div>
          )}
          {isDemo ? (
            <p className="card-note">A demo&apos;s orders go after two hours, so only those are counted here. Cancelled orders are left out.</p>
          ) : (
            <p className="card-note">
              {usage.data.lastOrderAt ? `${counted(usage.data.ordersEver, "order")} ever, the last ${ago(usage.data.lastOrderAt, now)} (${when(usage.data.lastOrderAt)}). ` : ""}
              Days are London days. Cancelled orders are left out of the sales, but not of the orders ever and the last order. Counter and phone orders count as paid in person.
            </p>
          )}
        </div>
      ) : usage.problem ? null : (
        <Bones rows={6} />
      )}
      <ReadAt at={usage.readAt} busy={usage.busy} onAgain={usage.reload} what="the sales" />
    </Card>
  );
}

function Total({ name, value, note, testId }: { name: string; value: string; note?: string; testId: string }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>
        <span className="sales-value" data-testid={testId}>
          {value}
        </span>
        {note ? <span className="sales-under">{note}</span> : null}
      </dd>
    </div>
  );
}

/** One way of splitting the sales: how many orders each part has, what they came to, and its share of the money. */
function SalesSplit({ title, splits, period, testId }: { title: string; splits: Split[]; period: UsagePeriod; testId: string }) {
  return (
    <section data-testid={testId}>
      <h3>{title}</h3>
      <ul>
        {splits.map((split) => (
          <li key={split.key} data-part={split.key}>
            <span>{PART_WORDS[split.key] ?? split.key}</span>
            <strong>{shareText(split.salesPence, period.salesPence)}</strong>
            {/* The share once more, for the eye. */}
            <span className="sales-bar" aria-hidden>
              <span style={{ width: `${share(split.salesPence, period.salesPence) ?? 0}%` }} />
            </span>
            <span>{counted(split.orders, "order")}</span>
            <span>{money(split.salesPence)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
