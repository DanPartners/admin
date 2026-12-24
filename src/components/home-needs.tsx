"use client";

import { Check, ChevronRight, Eye } from "lucide-react";
import Link from "next/link";
import { counted, listed } from "@/lib/format";
import { countsOf, INBOX_TABS, inboxPath, itemMark, itemsOf, longestOf, theirGroups, waitingGroups, waitingNumber, type InboxItem } from "@/lib/inbox";
import { personState } from "@/lib/person";
import { DOMAINS, SERVICES, WAITLIST } from "@/lib/questions";
import { useAdmin } from "./admin-context";
import { Bones, Card } from "./card";
import { Figure, knownOf } from "./figure";
import { ItemLines, KIND_ICONS } from "./inbox-row";
import { LoadError } from "./load-error";
import { ReadAt } from "./read-at";
import { Pill } from "./ui";
import { useAnswer } from "./use-answer";
import { useNow } from "./use-now";

/** The rows shown here, on a phone and elsewhere (`.home-needs` in src/app/home.css). */
const ROWS = { phone: 5, wide: 6 };

/**
 * What only Dan can settle, the first of it in the Inbox's own order. A row
 * opens that very item there. Nothing is settled here, because what somebody
 * wrote is read before they are let in.
 */
export function HomeNeeds() {
  const { answers } = useAdmin();
  const waitlist = useAnswer(WAITLIST);
  const domains = useAnswer(DOMAINS);
  const services = useAnswer(SERVICES);
  const now = useNow();

  const lists = { waitlist: waitlist.data ?? null, domains: domains.data ?? null };
  const number = waitingNumber(lists);
  const items = itemsOf(waitingGroups(lists));
  const longest = longestOf(items);
  const both = [
    { ...waitlist, name: "join requests" },
    { ...domains, name: "domains" },
  ];
  const failed = both.filter((one) => one.problem);
  const busy = both.some((one) => one.busy);
  // Half of it would be rows that move down a moment later.
  const reading = both.some((one) => one.data === undefined && !one.problem);
  const readAt = both.flatMap((one) => one.readAt ?? []);
  const down = (services.data ?? []).filter((service) => service.state === "down");

  return (
    <Card title="Needs you" after={number ? <Waiting number={number} /> : null}>
      {down.map((service) => (
        <div key={service.name} className="home-down" data-testid="waiting-for" data-what={`down-${service.name}`}>
          <LoadError busy={services.busy} onRetry={services.reload}>
            {service.name} does not answer. Every shop may be affected.
          </LoadError>
        </div>
      ))}
      <ul className="home-kinds">
        {INBOX_TABS.filter(({ tab }) => tab !== "all").map(({ tab, name }) => {
          const kind = tab === "requests" ? "person" : "domain";
          const Icon = KIND_ICONS[kind];
          return (
            <li key={tab}>
              <Link href={inboxPath({ tab })} prefetch={false}>
                <Icon size={16} aria-hidden />
                <strong>
                  <Figure value={knownOf<unknown, number>(kind === "person" ? waitlist : domains, () => countsOf(items)[tab])} />
                </strong>{" "}
                {name}
              </Link>
            </li>
          );
        })}
      </ul>
      {failed.length > 0 ? (
        <LoadError busy={failed.some((one) => one.busy)} onRetry={() => failed.forEach((one) => one.reload())}>
          The {listed(failed.map((one) => one.name))} could not be read{failed.every((one) => one.data) ? " again" : ""}. {failed[0].problem}
        </LoadError>
      ) : null}
      {reading ? (
        <Bones rows={ROWS.wide} />
      ) : items.length > 0 ? (
        <div className="inbox-group">
          <ul>
            {items.slice(0, ROWS.wide).map((item) => (
              <NeedsRow key={item.code} item={item} longest={longest} now={now} />
            ))}
          </ul>
        </div>
      ) : failed.length > 0 ? null : (
        <div className="list-empty" data-testid="nothing-waiting">
          <Check size={24} aria-hidden />
          <p data-testid="waiting-words">Nothing {down.length > 0 ? "else " : ""}is waiting for you.</p>
        </div>
      )}
      {reading || items.length > 0 || failed.length > 0 ? (
        <Link href={inboxPath()} prefetch={false} className="home-more">
          <span className="is-phone">{moreWords(number, ROWS.phone)}</span>
          <span className="is-wide">{moreWords(number, ROWS.wide)}</span>
          <ChevronRight size={16} aria-hidden />
        </Link>
      ) : null}
      {number === null ? null : <TheirTurn items={itemsOf(theirGroups(lists, now))} now={now} />}
      {reading ? (
        <>
          <p className="home-more" aria-hidden>
            <span className="bone" />
          </p>
          <p className="read-at" aria-hidden>
            <span className="bone" />
          </p>
        </>
      ) : readAt.length > 0 ? (
        <ReadAt at={Math.min(...readAt)} busy={busy} onAgain={() => void answers.refresh(0)} what="everything on this page" />
      ) : null}
    </Card>
  );
}

/** The same number as in the menu and over the Inbox. */
function Waiting({ number }: { number: number }) {
  return (
    <>
      <span aria-hidden>
        <Pill>{number.toLocaleString("en-GB")}</Pill>
      </span>
      <span className="sr-only" data-testid="waiting-words">
        {counted(number, "thing")} {number === 1 ? "is" : "are"} waiting for you.
      </span>
    </>
  );
}

function NeedsRow({ item, longest, now }: { item: InboxItem; longest: InboxItem | null; now: number }) {
  const mark = itemMark(item, longest, now);
  return (
    <li data-tone={mark && mark.tone !== "none" ? mark.tone : undefined} data-testid="waiting-for" data-what={item.kind === "person" ? "asked" : item.request.status}>
      <Link href={inboxPath({ open: item.code })} prefetch={false} className="inbox-row">
        <ItemLines item={item} mark={mark} now={now} />
      </Link>
    </li>
  );
}

/** How many there are beyond the rows here. While that is not known, or with no more, it is only the way there. */
function moreWords(number: number | null, rows: number): string {
  return number !== null && number > rows ? `${(number - rows).toLocaleString("en-GB")} more in the inbox` : "Open the inbox";
}

/** What waits for somebody else, in a line: it is in no number. An invite that has ended stands out, because that person is easily forgotten. */
function TheirTurn({ items, now }: { items: InboxItem[]; now: number }) {
  if (items.length === 0) return null;
  const { requests, domains } = countsOf(items);
  const ended = items.filter((item) => item.kind === "person" && personState(item.entry, now) === "ended").length;
  const invited = requests - ended;
  const going = [invited > 0 ? `${invited.toLocaleString("en-GB")} invited` : "", domains > 0 ? counted(domains, "domain") : ""].filter(Boolean);
  return (
    <Link href={inboxPath({ show: "theirs" })} prefetch={false} className="home-more home-theirs" data-testid="their-turn">
      <Eye size={16} aria-hidden />
      <span>
        {/* A number stays on the line of its word. */}
        <span>Their turn{going.length > 0 ? `: ${going.map((words) => words.replace(" ", "\u00a0")).join(", ")}` : ""}</span>{" "}
        {ended > 0 ? (
          <span className="is-late">
            {counted(ended, "invite")} {ended === 1 ? "has" : "have"} ended
          </span>
        ) : null}
      </span>
      <ChevronRight size={16} aria-hidden />
    </Link>
  );
}
