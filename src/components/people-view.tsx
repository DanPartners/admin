"use client";

import { Plus, Users } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useRef, type MouseEvent } from "react";
import type { Known } from "@/lib/answers";
import type { Shop, WaitingEntry } from "@/lib/api";
import { backStep } from "@/lib/back-step";
import { counted } from "@/lib/format";
import {
  invitedByDan,
  isOnPeopleTab,
  nameOf,
  newest,
  onPeopleTab,
  parsePeopleView,
  peopleOf,
  peopleOrders,
  peoplePath,
  peopleRows,
  rowMark,
  rowPath,
  SHOP_KINDS,
  WISHES,
  wishWords,
  type PeopleSort,
  type PeopleTab,
  type PeopleView as View,
  type Person,
  type PersonRow,
} from "@/lib/person";
import { SHOPS, WAITLIST } from "@/lib/questions";
import { useAdmin } from "./admin-context";
import { inviteSomeone } from "./asks";
import { Breaks } from "./breaks";
import { DataTable, type DataColumn } from "./data-table";
import { FilterToolbar } from "./filter-toolbar";
import { Head } from "./head";
import { LoadError } from "./load-error";
import { ReadAt } from "./read-at";
import { RowLink } from "./row-link";
import { StateWord } from "./state-word";
import type { TabCount } from "./tabs";
import { Button } from "./ui";
import { useAnswer } from "./use-answer";
import { useListPlace } from "./use-list-place";
import { useNow } from "./use-now";

const TABS: { value: PeopleTab; label: string }[] = [
  { value: "all", label: "Everyone" },
  { value: "waiting", label: "Waiting" },
  { value: "invited", label: "Invited" },
  { value: "joined", label: "Joined" },
];

/** An entry goes in time and a shop stays, so whoever has joined is found by both. */
const needsShops = (tab: PeopleTab) => tab === "all" || tab === "joined";

/**
 * Everybody on the way in: who asked, who is invited and who has a shop
 * (DAN-227). The tab, the filters and the order are in the address, so Back
 * undoes one. What is typed is not: it can be an email.
 */
export function PeopleView() {
  const { actions } = useAdmin();
  const now = useNow();
  const view = parsePeopleView(useSearchParams());
  const address = peoplePath(view);
  const waitlist = useAnswer(WAITLIST);
  const shops = useAnswer(SHOPS);
  const parts = needsShops(view.tab) ? [waitlist, shops] : [waitlist];
  const failed = parts.filter(({ problem }) => problem !== null);
  // One that could not be read does not hold up the other.
  const isRead = parts.some(({ data }) => data) && parts.every(({ data, problem }) => data || problem);
  const { typed, setTyped, openedId, open } = useListPlace("/people", address, isRead);
  const page = useRef<HTMLDivElement>(null);

  const people = peopleOf(waitlist.data ?? [], shops.data ?? []);
  const rows = isRead ? peopleRows(people, view, typed, now) : undefined;
  const isNarrowed = typed.trim() !== "" || view.kind !== null || view.wish !== null;
  // With a part missing, a list without anybody would say too much.
  const hasList = rows ? rows.length > 0 || isNarrowed || parts.every(({ data }) => data) : failed.length < parts.length;

  function show(next: View) {
    const path = peoplePath(next);
    if (path !== address) backStep.show(path);
  }

  /** From the words of an empty list, which go as rows come. With keys the focus then needs a place. */
  function look(event: MouseEvent, next: View, words: string) {
    setTyped(words);
    show(next);
    if (event.detail > 0) return;
    const to = next.tab === view.tab ? "input[type=search]" : `.tab[data-value="${next.tab}"]`;
    // The tabs are there twice, for two widths. The one that is not shown takes no focus.
    page.current?.querySelectorAll<HTMLElement>(to).forEach((one) => one.focus());
  }

  /** How many there are behind a tab, whatever is typed or chosen. Only once all of them are read: a number that is too small would be believed. */
  function numberOn(tab: PeopleTab): TabCount {
    const needed = needsShops(tab) ? [waitlist, shops] : [waitlist];
    if (needed.every(({ data }) => data)) return people.filter((person) => isOnPeopleTab(tab, person, now)).length;
    return needed.some(({ data, problem }) => !data && problem) ? "failed" : null;
  }

  const inviteOne = () => actions.ask(inviteSomeone());
  const all = onPeopleTab(view, "all");
  const elsewhere = view.tab !== "all" && isNarrowed && shops.data ? peopleRows(people, all, typed, now).length : 0;
  const empty =
    isNarrowed && people.length > 0
      ? {
          icon: Users,
          words: <NobodyFits typed={typed.trim()} hasFilters={view.kind !== null || view.wish !== null} />,
          action: (
            <div className="list-ways">
              <Button onClick={(event) => look(event, { ...view, kind: null, wish: null }, "")}>Clear</Button>
              {elsewhere > 0 ? <Button onClick={(event) => look(event, all, typed)}>{elsewhere.toLocaleString("en-GB")} in Everyone</Button> : null}
            </div>
          ),
        }
      : nobodyYet(view.tab, inviteOne);

  return (
    <div ref={page} className="stack">
      <Head
        title="People"
        tabs={{
          label: "Which people",
          value: view.tab,
          options: TABS.map((one) => ({ ...one, count: numberOn(one.value) })),
          onChoose: (tab) => show(onPeopleTab(view, tab)),
          testId: "people-tabs",
        }}
        actions={
          <>
            <Button variant="accent" className="not-on-phone" onClick={inviteOne} data-testid="invite-new">
              <Plus size={18} aria-hidden />
              Invite someone
            </Button>
            <button type="button" className="round on-phone" aria-label="Invite someone" onClick={inviteOne}>
              <Plus size={18} aria-hidden />
            </button>
          </>
        }
      >
        <p>People who asked to join Dan or own a shop. Never customers.</p>
      </Head>
      <FilterToolbar
        label="Which people are shown"
        search={{ label: "Shop, email, till or words", text: typed, onText: setTyped, testId: "people-search" }}
        filters={[
          { name: "Kind of shop", value: view.kind ?? "", options: SHOP_KINDS, onChoose: (kind) => show({ ...view, kind: kind || null }) },
          { name: "Would like", value: view.wish ?? "", options: WISHES, onChoose: (wish) => show({ ...view, wish: wish || null }) },
        ]}
        result={rows ? `Show ${counted(rows.length, "person", "people")}` : "Show the people"}
        onClear={() => {
          setTyped("");
          show({ ...view, kind: null, wish: null });
        }}
      />
      {failed.length > 0 ? (
        <LoadError busy={failed.some(({ busy }) => busy)} onRetry={() => failed.forEach(({ reload }) => reload())}>
          {unreadWords(waitlist, needsShops(view.tab) ? shops : null)} {failed[0].problem}
        </LoadError>
      ) : null}
      {hasList ? (
        <DataTable<PersonRow, PeopleSort>
          name="people"
          label="People"
          rows={rows}
          columns={columnsOf(now, open)}
          rowKey={({ person }) => person.key}
          rowProps={({ person }) => ({ "data-testid": "person-row", "data-email": person.email })}
          order={view}
          orders={peopleOrders(view)}
          onOrder={(order) => show({ ...view, ...order })}
          count={counted(rows?.length ?? 0, "person", "people")}
          isOld={parts.some(({ old }) => old)}
          empty={empty}
          openedKey={openedId}
          footer={
            <>
              {rows?.length ? (
                <p className="card-note">
                  The cloud removes an entry 12 months after the form was last sent, with everything they wrote.
                  {needsShops(view.tab) ? " An owner stays as long as their shop does. Owners of test shops are left out." : ""}
                </p>
              ) : null}
              <ReadAt
                at={parts.reduce<number | null>((oldest, { readAt }) => (oldest === null || readAt === null ? (readAt ?? oldest) : Math.min(oldest, readAt)), null)}
                busy={parts.some(({ busy }) => busy)}
                onAgain={() => parts.forEach(({ reload }) => reload())}
                what="the list"
              />
            </>
          }
          testId="people-list"
        />
      ) : null}
    </div>
  );
}

/** What could not be read, and who is missing for that. */
function unreadWords(waitlist: Known<WaitingEntry[]>, shops: Known<Shop[]> | null): string {
  if (waitlist.problem && shops?.problem) return `The waiting list and the shops could not be read${waitlist.data && shops.data ? " again" : ""}.`;
  if (waitlist.problem) return `The waiting list could not be read${waitlist.data ? " again" : shops ? ", so only the owners of shops are here" : ""}.`;
  return `The shops could not be read${shops?.data ? " again" : ", so an owner whose entry has gone is missing here"}.`;
}

function NobodyFits({ typed, hasFilters }: { typed: string; hasFilters: boolean }) {
  return (
    <span data-testid="no-person-matches">
      {typed ? (
        <>
          Nobody here fits “{typed}”{hasFilters ? " and the filters" : ""}.
        </>
      ) : (
        "Nobody here fits the filters."
      )}
    </span>
  );
}

/** A tab with nobody on it at all. */
function nobodyYet(tab: PeopleTab, onInvite: () => void) {
  const words = {
    all: "Nobody has asked to join yet. Whoever sends the form on dan.partners is here from then on.",
    waiting: "Nobody is waiting for an invite.",
    invited: "Nobody has an invite that they have not used.",
    joined: "Nobody has joined yet.",
  };
  return { icon: Users, words: <span data-testid="nobody-yet">{words[tab]}</span>, action: tab === "all" ? <Button onClick={onInvite}>Invite someone</Button> : null };
}

/** Beside a name: the email, or why there is no other name. */
function besideName(person: Person): string | null {
  const { email, entry } = person;
  if (nameOf(person) !== email) return email;
  if (!entry || entry.answers.length > 0) return null;
  return invitedByDan(entry) ? "invited by Dan" : "left only an email";
}

function columnsOf(now: number, onOpen: (key: string) => void): DataColumn<PersonRow, PeopleSort>[] {
  return [
    {
      key: "name",
      header: "Shop or email",
      sortKey: "name",
      firstDir: "asc",
      render: ({ person, because }) => {
        const beside = besideName(person);
        const isBeside = because !== null && because.text === beside;
        return (
          <>
            <RowLink href={rowPath(person, now)} className="row-name" onClick={() => onOpen(person.key)}>
              <Breaks text={nameOf(person)} />
            </RowLink>
            {beside ? <span className={isBeside ? "row-more is-whole" : "row-more in-table"}>{beside}</span> : null}
            {because && !isBeside ? <span className="row-more is-whole">{because.isTheirs ? `“${because.text}”` : because.text}</span> : null}
          </>
        );
      },
    },
    { key: "state", header: "State", sortKey: "since", className: "is-end", render: ({ person }) => <StateWord mark={rowMark(person, now)} testId="person-state" /> },
    {
      key: "kind",
      header: "Kind",
      className: "is-quiet is-second",
      render: ({ person: { entry } }) => {
        const [kind, till] = entry ? [newest(entry, "shopType"), newest(entry, "pos")] : ["", ""];
        return (
          <>
            <Answer said={kind} />
            <span className="in-rows">{[kind, till].filter(Boolean).join(" · ")}</span>
          </>
        );
      },
    },
    { key: "till", header: "Till now", className: "in-table is-extra", render: ({ person: { entry } }) => <Answer said={entry ? newest(entry, "pos") : ""} /> },
    { key: "wish", header: "Would like", className: "in-table is-extra", render: ({ person: { entry } }) => <Answer said={entry ? wishWords(entry) : ""} /> },
  ];
}

/** What they answered, in a column of its own. */
function Answer({ said }: { said: string }) {
  if (said) return <span className="row-said in-table">{said}</span>;
  return (
    <span className="in-table">
      <span aria-hidden>-</span>
      <span className="sr-only">No answer</span>
    </span>
  );
}
