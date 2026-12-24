"use client";

import { Clock } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRef, type MouseEvent } from "react";
import { daysOf, logLines, logPath, LOG_VIEW, parseLogView, reachWords, shownLines, tabOf, whatOptions, WHO_OPTIONS, type LogLine, type LogTab, type LogView } from "@/lib/activity";
import { ACTIVITY_LINES } from "@/lib/api";
import { backStep } from "@/lib/back-step";
import { clock, counted } from "@/lib/format";
import { ACTIVITY, DEMOS, SHOPS } from "@/lib/questions";
import { shopPath } from "@/lib/shop";
import { LoadingRows } from "./data-table";
import { FilterToolbar } from "./filter-toolbar";
import { Head } from "./head";
import { LoadError } from "./load-error";
import { ReadAt } from "./read-at";
import { SearchField } from "./search-field";
import { Button } from "./ui";
import { useAnswer } from "./use-answer";
import { useListPlace } from "./use-list-place";
import { useNow } from "./use-now";

const TABS: { value: LogTab; label: string; one: string }[] = [
  { value: "changes", label: "Changes", one: "change" },
  { value: "sign-ins", label: "Sign-ins", one: "sign-in" },
];

/**
 * Everything done in Dan's admin and who did it, the newest first (DAN-227).
 * Nothing here changes anything. The tab and the filters are in the address, so
 * Back undoes one. What is typed is not: it can be an email.
 */
export function ActivityView() {
  const params = useSearchParams();
  const view = parseLogView(params);
  const address = logPath(view);
  const activity = useAnswer(ACTIVITY);
  const shops = useAnswer(SHOPS);
  const demos = useAnswer(DEMOS);
  // A line has only the id of its shop. Without the names it would say less, and lead nowhere.
  const isNaming = [shops, demos].some(({ data, problem }) => !data && !problem);
  const lines = activity.data && !isNaming ? logLines(activity.data, [...(shops.data ?? []), ...(demos.data ?? [])]) : undefined;
  const { typed, setTyped, openedId, open } = useListPlace("/activity", address, lines !== undefined);
  const page = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);

  const [tab, otherTab] = view.tab === "changes" ? TABS : [...TABS].reverse();
  const shown = lines && shownLines(lines, view, typed);
  const failed = [activity, shops, demos].filter(({ problem }) => problem);
  const search = { label: "Shop, email, domain or words", text: typed, onText: setTyped, testId: "activity-search" };

  function show(next: LogView) {
    const path = logPath(next);
    if (path !== address) backStep.show(path);
  }

  function choose(name: "what" | "who", value: string) {
    const next = new URLSearchParams(params);
    next.set(name, value);
    show(parseLogView(next));
  }

  /** From the words of an empty list, which go as lines come. With keys the focus then needs a place. */
  function look(event: MouseEvent, next: LogView, words: string) {
    setTyped(words);
    show(next);
    if (event.detail > 0) return;
    const to = next.tab === view.tab ? "input[type=search]" : `.tab[data-value="${next.tab}"]`;
    // The tabs are there twice, for two widths. The one that is not shown takes no focus.
    page.current?.querySelectorAll<HTMLElement>(to).forEach((one) => one.focus());
  }

  return (
    <div ref={page} className="stack">
      <Head
        title="Activity"
        tabs={{
          label: "Which lines",
          value: view.tab,
          options: TABS.map(({ value, label }) => ({ value, label, count: activity.data ? activity.data.filter((entry) => tabOf(entry) === value).length : activity.problem ? "failed" : null })),
          onChoose: (next) => show({ ...LOG_VIEW, tab: next }),
          testId: "activity-tabs",
        }}
      />
      {view.tab === "sign-ins" ? (
        // Only Dan signs in, so there is nothing to filter by.
        <div className="filters">
          <div className="filter-bar">
            <SearchField ref={field} {...search} />
          </div>
        </div>
      ) : (
        <FilterToolbar
          label="Which changes are shown"
          search={search}
          filters={[
            { name: "What", value: view.what ?? "", options: whatOptions(activity.data ?? []), onChoose: (value) => choose("what", value) },
            { name: "Who", value: view.who ?? "", options: WHO_OPTIONS, onChoose: (value) => choose("who", value) },
          ]}
          result={shown ? `Show ${counted(shown.length, "change")}` : "Show the changes"}
          onClear={() => {
            setTyped("");
            show(LOG_VIEW);
          }}
        />
      )}
      {failed.length > 0 ? (
        <LoadError busy={failed.some(({ busy }) => busy)} onRetry={() => failed.forEach(({ reload }) => reload())}>
          {failed[0] === activity ? "The log" : "The names of the shops"} could not be read{failed[0].data ? " again" : ""}. {failed[0].problem}
        </LoadError>
      ) : null}
      {shown ? (
        <div className={`data-list log is-${view.tab}${activity.old ? " is-old" : ""}`} data-testid="activity">
          <p className="sr-only" role="status">
            {shown.length === 0 ? "" : `${shown.length} shown`}
          </p>
          {shown.length === 0 ? (
            <div className="list-empty" role="status">
              <Clock size={24} aria-hidden />
              <NothingHere view={view} typed={typed.trim()} all={lines} otherTab={otherTab} onLook={look} />
            </div>
          ) : (
            <>
              <div className="list-top">
                <p>{counted(shown.length, tab.one)}</p>
              </div>
              <Days lines={shown} openedKey={openedId} onOpen={open} />
            </>
          )}
          {activity.data?.length ? <p className="card-note">{reachWords(activity.data)} The links and keys themselves are never written down.</p> : null}
          <ReadAt at={activity.readAt} busy={activity.busy} onAgain={activity.reload} what="the log" />
        </div>
      ) : activity.problem ? null : (
        <LoadingRows />
      )}
    </div>
  );
}

function Days({ lines, openedKey, onOpen }: { lines: LogLine[]; openedKey: string | null; onOpen: (key: string) => void }) {
  const now = useNow();
  return daysOf(lines, now).map(({ day, words, lines }) => (
    <div key={day} className="log-day">
      <h2>{words}</h2>
      <ol>
        {lines.map((line) => (
          <Line key={line.key} line={line} isOpened={line.key === openedKey} onOpen={() => onOpen(line.key)} />
        ))}
      </ol>
    </div>
  ));
}

function Line({ line: { entry, words, shop, name, detail }, isOpened, onOpen }: { line: LogLine; isOpened: boolean; onOpen: () => void }) {
  return (
    <li className="log-line" data-testid="activity-entry" data-action={entry.action} data-shop={entry.shop ?? undefined} data-opened={isOpened || undefined}>
      <time className="log-time" dateTime={entry.at}>
        {clock(entry.at)}
      </time>{" "}
      <div className="log-what">
        <strong>{words}</strong>{" "}
        <div className="log-about">
          {shop ? (
            <Link href={shopPath(shop)} prefetch={false} className="row-name" onClick={onOpen}>
              {shop.name}
            </Link>
          ) : name ? (
            <span className="log-name">{name}</span>
          ) : null}{" "}
          {detail ? <span>{detail}</span> : null}
        </div>
      </div>{" "}
      <span className="log-who">{entry.email}</span>
    </li>
  );
}

/** Why the list is empty, and the ways on: all of it again, or the other tab where the same words are found. */
function NothingHere({
  view,
  typed,
  all,
  otherTab,
  onLook,
}: {
  view: LogView;
  typed: string;
  all: LogLine[];
  otherTab: (typeof TABS)[number];
  onLook: (event: MouseEvent, next: LogView, words: string) => void;
}) {
  const hasFilters = view.what !== null || view.who !== null;
  if (!all.some(({ entry }) => tabOf(entry) === view.tab) || !(typed || hasFilters)) {
    return <p data-testid="no-activity">{all.length < ACTIVITY_LINES ? "Nothing here yet." : `Nothing among the last ${ACTIVITY_LINES} lines of the whole log.`}</p>;
  }
  const other: LogView = { ...LOG_VIEW, tab: otherTab.value };
  // A sign-in has nothing to filter by.
  const elsewhere = hasFilters ? 0 : shownLines(all, other, typed).length;
  return (
    <>
      <p data-testid="no-line-matches">{typed ? `Nothing here fits “${typed}”${hasFilters ? " and the filters" : ""}.` : "No change here fits the filters."}</p>
      <div className="list-ways">
        <Button onClick={(event) => onLook(event, { ...LOG_VIEW, tab: view.tab }, "")}>Clear</Button>
        {elsewhere > 0 ? (
          <Button onClick={(event) => onLook(event, other, typed)}>
            {elsewhere.toLocaleString("en-GB")} in {otherTab.label}
          </Button>
        ) : null}
      </div>
    </>
  );
}
