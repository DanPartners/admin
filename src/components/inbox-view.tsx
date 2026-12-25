"use client";

import { ChevronDown, ChevronLeft, ChevronUp } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useRef, useState, type MouseEvent } from "react";
import type { Action } from "@/lib/action";
import { backStep } from "@/lib/back-step";
import { counted, listed } from "@/lib/format";
import {
  countsOf,
  INBOX_TABS,
  inboxPath,
  itemsOf,
  itemSubject,
  itemTitle,
  parseInboxView,
  staysAfter,
  sumWords,
  type InboxItem,
  type InboxShow,
  type InboxView as View,
} from "@/lib/inbox";
import { AdminContext, useAdmin } from "./admin-context";
import { useAskAbout } from "./ask-ai";
import { Bones } from "./card";
import { ChoiceMenu, type ChoiceGroup } from "./choice-menu";
import { Head } from "./head";
import { ItemBody, ItemButtons } from "./inbox-item";
import { InboxList } from "./inbox-list";
import { Layer } from "./layer";
import { LoadError } from "./load-error";
import { Notices } from "./notices";
import { Tabs } from "./tabs";
import { useInboxKeys } from "./use-inbox-keys";
import { useInboxLists } from "./use-inbox-lists";
import { useInboxOpen } from "./use-inbox-open";
import { useInboxPanes } from "./use-inbox-panes";

/**
 * What only Dan can settle, in one list, and what is open beside it (DAN-227).
 * Where the page has no room for both, one of the two has all of it.
 */
export function InboxView() {
  const admin = useAdmin();
  const view = parseInboxView(useSearchParams());
  const { tab, show } = view;
  const page = useRef<HTMLDivElement>(null);
  const panes = useInboxPanes(page);
  const lists = useInboxLists();
  const inbox = useInboxOpen({ page, panes, view, lists });
  const { items, isReady, code, open, isOne, step } = inbox;
  const letterKeys = useInboxKeys(step);
  useAskAbout(open ? itemSubject(open.item) : null);

  const all = itemsOf(lists.groups[show]);
  const counts = lists.isWhole ? countsOf(all) : null;
  const go = (next: Partial<View>) => backStep.show(inboxPath({ tab, show, ...next }));
  const isEmpty = isReady && items.length === 0 && code === null;

  const showButton = (onPhone: boolean) => (
    <ShowButton show={show} onPhone={onPhone} onShow={(next) => go({ show: next })} letterKeys={letterKeys.isOn} onLetterKeys={letterKeys.turn} />
  );
  const steps = (className: string) => <StepButtons hasStep={inbox.hasStep} onStep={step} className={className} />;

  /** What was asked from the open item and was done takes that item out of the list, unless it is still somebody else's turn. */
  function askOf(item: InboxItem) {
    return (action: Action) =>
      admin.actions.ask({
        ...action,
        run: async (token, typed) => {
          const done = await action.run(token, typed);
          if (!staysAfter(show, action.id)) lists.settle(item);
          return done;
        },
      });
  }

  function dropStrayPress(event: MouseEvent<HTMLElement>) {
    // A menu that a button here has opened is not in it, though React says so.
    if (!event.currentTarget.contains(event.target as Node) || !inbox.isStray(event.detail)) return;
    event.preventDefault();
    event.stopPropagation();
  }

  return (
    <div ref={page} className="inbox-page" data-open={isOne || undefined}>
      {isOne ? (
        <Head title={open?.place ?? "Inbox"} back={{ href: inbox.list, label: "Inbox", onBack: inbox.close }} actions={steps("not-on-phone")} />
      ) : (
        <>
          <Head title="Inbox" actions={showButton(true)}>
            {/* Its line is there from the start, so that nothing jumps when the lists come. */}
            {!isReady ? "\u00a0" : lists.isWhole && all.length > 0 ? <p data-testid="inbox-sum">{sumWords(all, show, lists.now)}</p> : null}
          </Head>
          <div className="inbox-choose">
            <Tabs
              label="Kind of work"
              value={tab}
              options={INBOX_TABS.map((one) => ({ value: one.tab, label: one.name, count: counts?.[one.tab] ?? null }))}
              onChoose={(next) => go({ tab: next })}
              className="is-full"
              testId="inbox-tabs"
            />
            {showButton(false)}
          </div>
        </>
      )}
      <p className="sr-only" role="status">
        {open ? `${open.place}: ${itemTitle(open.item)}` : isReady && !isOne ? counted(items.length, "thing") : ""}
      </p>

      <div className="inbox" data-empty={isEmpty || undefined}>
        <div className="inbox-list">
          <InboxList
            view={view}
            lists={lists}
            isReady={isReady}
            openCode={panes === 2 ? code : null}
            lastCode={inbox.lastCode}
            onOpen={inbox.openRow}
            onShow={(next) => go({ show: next })}
          />
          {letterKeys.isOn && items.length > 1 ? (
            <p className="inbox-keys">
              <kbd>J</kbd> next <kbd>K</kbd> the one before
            </p>
          ) : null}
        </div>

        <div className="inbox-pane">
          {/* Another one starts afresh, at its top. */}
          <section key={code} className="inbox-item" aria-label={open ? itemTitle(open.item) : undefined} onClickCapture={dropStrayPress}>
            {open ? (
              <ItemBody item={open.item} headingRef={inbox.heading} />
            ) : inbox.isUnknown ? (
              <LoadError busy={lists.missing.some((source) => source.busy)} onRetry={() => lists.missing.forEach((source) => source.reload())}>
                This may be one of the {listed(lists.missing.map((source) => source.name))}, which could not be read. {lists.missing[0]?.problem}
              </LoadError>
            ) : (
              <Bones rows={5} />
            )}
          </section>
          {open || isOne ? (
            <div className="inbox-foot">
              {open ? (
                <>
                  <Notices className="inbox-note" />
                  {/* It stays while the item over it changes, so that what was done is read out. */}
                  <div className="inbox-bar" onClickCapture={dropStrayPress}>
                    <AdminContext value={{ ...admin, actions: { ...admin.actions, ask: askOf(open.item) } }}>
                      <ItemButtons key={open.item.code} item={open.item} />
                    </AdminContext>
                  </div>
                </>
              ) : null}
              {isOne ? (
                <div className="inbox-nav on-phone">
                  <button type="button" className="link-button" onClick={inbox.close}>
                    <ChevronLeft size={18} aria-hidden />
                    Inbox
                  </button>
                  {steps("")}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** To the item before and after this one. At an end they stay, and do nothing. */
function StepButtons({ hasStep, onStep, className }: { hasStep: (by: 1 | -1) => boolean; onStep: (by: 1 | -1) => void; className: string }) {
  return (
    <span className={`inbox-steps ${className}`}>
      <button type="button" className="round" aria-label="The one before" aria-disabled={!hasStep(-1)} onClick={() => onStep(-1)}>
        <ChevronUp size={18} aria-hidden />
      </button>
      <button type="button" className="round" aria-label="The next one" aria-disabled={!hasStep(1)} onClick={() => onStep(1)}>
        <ChevronDown size={18} aria-hidden />
      </button>
    </span>
  );
}

const SHOWS: { value: InboxShow; label: string }[] = [
  { value: "waiting", label: "Waiting" },
  { value: "theirs", label: "Their turn" },
];

/** What the list shows. Whoever has a keyboard also has its letters here, on or off. */
function ShowButton({
  show,
  onShow,
  letterKeys,
  onLetterKeys,
  onPhone,
}: {
  show: InboxShow;
  onShow: (show: InboxShow) => void;
  /** Null where nobody has a keyboard. */
  letterKeys: boolean | null;
  onLetterKeys: (on: boolean) => void;
  /** In the head of the page on a phone, and beside the tabs elsewhere. */
  onPhone: boolean;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const groups: ChoiceGroup[] = [
    {
      label: "Show",
      value: show,
      options: SHOWS,
      onChoose: (value) => {
        setOpen(false);
        if (value !== show) onShow(value === "theirs" ? "theirs" : "waiting");
      },
    },
  ];
  if (letterKeys !== null) {
    groups.push({
      label: "Letter keys",
      value: letterKeys ? "on" : "off",
      options: [
        { value: "on", label: "On" },
        { value: "off", label: "Off" },
      ],
      onChoose: (value) => {
        setOpen(false);
        onLetterKeys(value === "on");
      },
    });
  }
  return (
    <>
      <button
        ref={button}
        type="button"
        className={`chip ${onPhone ? "on-phone" : "not-on-phone"}${show === "waiting" ? "" : " is-on"}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        data-testid={onPhone ? "show-on-phone" : "show"}
      >
        <span>
          <span className={onPhone ? "sr-only" : undefined}>Show: </span>
          {SHOWS.find(({ value }) => value === show)?.label}
        </span>
        <ChevronDown size={16} aria-hidden />
      </button>
      <Layer open={open} onClose={() => setOpen(false)} kind="menu" label="Show" from={button}>
        <ChoiceMenu label="Show" groups={groups} note={letterKeys === null ? undefined : "J opens the next one, and K the one before."} />
      </Layer>
    </>
  );
}
