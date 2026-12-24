"use client";

import { Check } from "lucide-react";
import { useId, type KeyboardEvent } from "react";
import { listed } from "@/lib/format";
import { groupsOn, inboxPath, itemsOf, longestOf, type InboxShow, type InboxTab, type InboxView } from "@/lib/inbox";
import { Bones } from "./card";
import { InboxRow } from "./inbox-row";
import { LoadError } from "./load-error";
import { ReadAt } from "./read-at";
import type { InboxLists, InboxSource } from "./use-inbox-lists";

/** The list of the Inbox, with what is missing from it and why. */
export function InboxList({
  view,
  lists,
  isReady,
  openCode,
  lastCode,
  onOpen,
  onShow,
}: {
  view: InboxView;
  lists: InboxLists;
  isReady: boolean;
  /** The item that is open beside the list. */
  openCode: string | null;
  /** The one that was opened last. */
  lastCode: string | null;
  onOpen: (code: string, byKey: boolean) => void;
  onShow: (show: InboxShow) => void;
}) {
  const { tab, show } = view;
  if (!isReady) {
    return (
      <div className="inbox-rows">
        <Bones rows={7} />
      </div>
    );
  }

  const groups = groupsOn(tab, lists.groups[show]);
  const longest = longestOf(itemsOf(lists.groups[show]));
  const sources = lists.on(tab);
  const readAt = sources.flatMap((source) => source.readAt ?? []);
  const others = itemsOf(groupsOn(tab, lists.groups[otherShow(show)])).length;
  return (
    <div className="inbox-rows" onKeyDown={moveBetweenRows}>
      <Missing sources={sources} />
      {groups.map((group) => (
        <Group key={group.key} name={group.name} count={group.items.length} testId={group.key}>
          {group.items.map((item) => (
            <InboxRow
              key={item.code}
              item={item}
              longest={longest}
              now={lists.now}
              href={inboxPath({ ...view, open: item.code })}
              isOpen={item.code === openCode}
              wasOpened={item.code === lastCode}
              onOpen={(byKey) => onOpen(item.code, byKey)}
            />
          ))}
        </Group>
      ))}
      {groups.length === 0 && sources.every((source) => source.data) ? <Empty tab={tab} show={show} others={others} onShow={onShow} /> : null}
      {readAt.length > 0 ? (
        <ReadAt
          at={Math.min(...readAt)}
          busy={sources.some((source) => source.busy)}
          onAgain={() => sources.forEach((source) => source.reload())}
          what="the inbox"
        />
      ) : null}
    </div>
  );
}

const otherShow = (show: InboxShow): InboxShow => (show === "waiting" ? "theirs" : "waiting");

/** The arrow keys go from row to row, and round at the ends. */
function moveBetweenRows(event: KeyboardEvent<HTMLElement>) {
  const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  const row = event.target;
  if (!by || !(row instanceof HTMLElement) || !row.matches(".inbox-row")) return;
  const rows = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(".inbox-row"));
  event.preventDefault();
  rows.at((rows.indexOf(row) + by) % rows.length)?.focus();
}

function Group({ name, count, testId, children }: { name: string; count: number; testId: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <section className="inbox-group" aria-labelledby={id} data-testid={testId}>
      <h2 id={id}>
        {name} <span>{count.toLocaleString("en-GB")}</span>
      </h2>
      <ul>{children}</ul>
    </section>
  );
}

/** Which of the two lists could not be read. The other is shown all the same. */
function Missing({ sources }: { sources: InboxSource[] }) {
  const failed = sources.filter((source) => source.problem !== null);
  const isAll = failed.length > 1 && failed.every((source) => !source.data);
  return (isAll ? [failed] : failed.map((source) => [source])).map((together) => {
    const [{ name, data, problem }] = together;
    const words = isAll || sources.length === 1 ? "" : ", so this list is not complete";
    return (
      <LoadError key={name} busy={together.some((source) => source.busy)} onRetry={() => together.forEach((source) => source.reload())}>
        The {listed(together.map((source) => source.name))} could not be read{data ? " again, so they may have changed" : words}. {problem}
      </LoadError>
    );
  });
}

/** What an empty list says, and what then waits for the other side. */
const NOTHING: Record<InboxShow, Record<InboxTab, string>> = {
  waiting: { all: "Nothing waits for you.", requests: "Nobody waits for an invite.", domains: "No domain waits for you." },
  theirs: { all: "Nothing waits for anybody else.", requests: "Nobody has an invite that is not used yet.", domains: "No domain waits for its owner." },
};

const OTHERS: Record<InboxShow, Record<InboxTab, (count: number) => string>> = {
  waiting: {
    all: (count) => (count === 1 ? "1 waits for somebody else." : `${count} wait for somebody else.`),
    requests: (count) => (count === 1 ? "1 is invited and has not joined." : `${count} are invited and have not joined.`),
    domains: (count) => (count === 1 ? "1 waits for its owner." : `${count} wait for their owner.`),
  },
  theirs: {
    all: (count) => (count === 1 ? "1 waits for you." : `${count} wait for you.`),
    requests: (count) => (count === 1 ? "1 waits for you." : `${count} wait for you.`),
    domains: (count) => (count === 1 ? "1 waits for you." : `${count} wait for you.`),
  },
};

/** `others`: how many the other choice under Show has. */
function Empty({ tab, show, others, onShow }: { tab: InboxTab; show: InboxShow; others: number; onShow: (show: InboxShow) => void }) {
  return (
    <div className="list-empty" tabIndex={-1} data-testid="nothing-waiting">
      <Check size={24} aria-hidden />
      <p>{NOTHING[show][tab]}</p>
      {others > 0 ? (
        <p>
          {OTHERS[show][tab](others)}{" "}
          <button type="button" className="link-button" onClick={() => onShow(otherShow(show))}>
            {show === "waiting" ? "Show their turn" : "Show what waits"}
          </button>
        </p>
      ) : null}
    </div>
  );
}
