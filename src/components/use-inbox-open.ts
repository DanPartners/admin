"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { backStep, STEP_MS } from "@/lib/back-step";
import { afterSettling, groupsOn, inboxPath, isOnTab, itemsOf, itemTitle, parseInboxView, stepFrom, type InboxItem, type InboxView } from "@/lib/inbox";
import { stepBefore } from "@/lib/list-memory";
import { notices } from "@/lib/notices";
import { useAdmin } from "./admin-context";
import { isFocusLost, useInboxFocus } from "./use-inbox-focus";
import type { InboxLists, InboxSource } from "./use-inbox-lists";

/** After one is settled the next opens by itself. A press this soon was not meant for that one. */
const STRAY_MS = 500;

/** An open item, and where it stands in the list: "2 of 7". */
type Drawn = { item: InboxItem; place: string };

/** Until the cloud answers again it is the same object. */
const sourceOf = (item: InboxItem) => (item.kind === "person" ? item.entry : item.request);
const isSame = (one: Drawn, other: Drawn) => one.place === other.place && sourceOf(one.item) === sourceOf(other.item);

const isKnown = (source: InboxSource) => source.data !== undefined || source.problem !== null;

/**
 * Which item is open, how one goes on to another, and what then has the focus.
 * It is in the address. Beside the list something is always open: the first one,
 * until another is chosen.
 */
export function useInboxOpen({ page, panes, view, lists }: { page: RefObject<HTMLElement | null>; panes: number; view: InboxView; lists: InboxLists }) {
  const { actions } = useAdmin();
  const list = inboxPath({ ...view, open: null });
  const items = itemsOf(groupsOn(view.tab, lists.groups[view.show]));
  const isReady = lists.on(view.tab).every(isKnown);

  // It stays open when newer ones come in above it. One that went while another was open by its address is no longer the first.
  const [first, setFirst] = useState({ list, code: "" });
  const isFirstGone = view.open !== null && first.code !== "" && !items.some((item) => item.code === first.code);
  if (isReady && (first.list !== list || isFirstGone || (first.code === "" && items.length > 0))) setFirst({ list, code: items[0]?.code ?? "" });
  const isFirstOpen = panes === 2 && isReady && first.list === list && first.code !== "";
  const code = view.open ?? (isFirstOpen ? first.code : null);
  const isOne = panes === 1 && code !== null;

  // It stays on the screen until the next one is there, also when the list has lost it.
  const at = items.findIndex((item) => item.code === code);
  const found: Drawn | null = at < 0 ? null : { item: items[at], place: `${(at + 1).toLocaleString("en-GB")} of ${items.length.toLocaleString("en-GB")}` };
  const [drawn, setDrawn] = useState<Drawn | null>(null);
  if (found && (!drawn || !isSame(found, drawn))) setDrawn(found);
  const open = found ?? (drawn && drawn.item.code === code ? drawn : null);

  const [lastCode, setLastCode] = useState<string | null>(null);
  if (code && code !== lastCode) setLastCode(code);

  const heading = useRef<HTMLHeadingElement>(null);
  const inPage = (selector: string) => page.current?.querySelector<HTMLElement>(selector);
  /** The name of what is open. Without that its place in the list, or what an empty list says. */
  const focusName = () => (heading.current ?? inPage(".inbox-row[data-opened]") ?? inPage(".inbox-row") ?? inPage(".list-empty"))?.focus({ preventScroll: true });

  // ---- Going from one to another ----
  /** What gets the focus once the next one is drawn. Without it only a focus that was lost goes to its name. */
  const focusOn = useRef<"name" | "row" | null>(null);
  const opensByItself = useRef(false);
  const openedAt = useRef(-STRAY_MS);

  /** In one pane the list is a step back from what is open. Beside the list the focus stays on the row, and Enter on the open one goes into the item. */
  function openRow(next: string, byKey: boolean) {
    if (panes === 1) focusOn.current = "name";
    else if (next === code && byKey) focusName();
    if (next !== view.open) backStep.show(inboxPath({ ...view, open: next }), panes === 2 || view.open !== null);
  }

  function step(by: 1 | -1) {
    // While J is held down the address is ahead of what is drawn.
    const from = parseInboxView(new URLSearchParams(window.location.search)).open ?? code;
    const next = from && stepFrom(items, from, by);
    if (!next) return;
    if (panes === 2 && document.activeElement?.matches(".inbox-row")) focusOn.current = "row";
    backStep.show(inboxPath({ ...view, open: next.code }), true);
  }

  function close() {
    if (stepBefore() === new URL(list, window.location.href).href) window.history.back();
    else backStep.show(list, true);
  }

  // ---- Once it is settled ----
  /** The list as it was with the open one in it, to know which comes next. */
  const before = useRef<InboxItem[]>([]);
  useLayoutEffect(() => {
    if (at >= 0) before.current = items;
  });

  const isGone = code !== null && at < 0 && lists.on("all").every(isKnown);
  /** It may be in the list that could not be read. */
  const isUnknown = isGone && !open && !lists.isWhole && !lists.placeOf(code);
  const isAsked = useSyncExternalStore(
    actions.subscribe,
    () => actions.read() !== null,
    () => false,
  );

  const goOn = useEffectEvent(() => {
    if (code === null) return;
    const byDan = lists.wasSettled(code);
    const place = byDan ? null : lists.placeOf(code);
    // It has gone to the other list: it is Dan's turn now, or it did so before this address was opened.
    if (place && (place.show === "waiting" || !open)) {
      if (open) notices.say(`${itemTitle(place.item)} waits for you now.`);
      backStep.show(inboxPath({ tab: isOnTab(view.tab, place.item) ? view.tab : "all", show: place.show, open: code }), true);
      return;
    }
    // An old address: there is no next one to go on with.
    if (!open) {
      notices.say("Already done.");
      close();
      return;
    }
    if (!byDan) notices.say(lists.became(open.item));
    const next = afterSettling(before.current, code, items) ?? items[0];
    opensByItself.current = next !== undefined;
    // Also with an address: without it, it would be the one that has just gone.
    setFirst({ list, code: next?.code ?? "" });
    if (view.open === null) return;
    if (next) backStep.show(inboxPath({ ...view, open: next.code }), true);
    else close();
  });
  // Not while a question lies over it: that may still show a link, or say why it was not done.
  const mustGoOn = isGone && !isUnknown && !isAsked;
  useEffect(() => {
    if (!mustGoOn) return;
    const since = performance.now();
    const timer = window.setInterval(() => {
      // The step of a question is one more with the same address, and is taken back a moment after it has closed.
      if (stepBefore() === window.location.href && performance.now() - since < STEP_MS) return;
      window.clearInterval(timer);
      goOn();
    }, 20);
    return () => window.clearInterval(timer);
  }, [mustGoOn, code]);

  // ---- What is seen, and what has the focus ----
  const was = useRef({ isReady: false, code, isOne });
  const onDrawn = useEffectEvent(() => {
    const last = was.current;
    was.current = { isReady, code, isOne };
    const focus = focusOn.current;
    focusOn.current = null;
    if (last.code !== code && opensByItself.current) {
      opensByItself.current = false;
      openedAt.current = performance.now();
    }
    const row = inPage(panes === 2 ? ".inbox-row[aria-current]" : ".inbox-row[data-opened]");
    if (panes === 2) row?.scrollIntoView({ block: "nearest" });
    // As the page opens nothing has had the focus yet, and the browser knows where it was.
    if (!last.isReady) return;
    if (panes === 1 && !isOne) {
      // The list again, where it was left.
      if (last.isOne) row?.scrollIntoView({ block: "center", behavior: "instant" });
      if (last.isOne || isFocusLost()) focusName();
      return;
    }
    if (isOne) window.scrollTo({ top: 0, behavior: "instant" });
    if (focus === "row") row?.focus({ preventScroll: true });
    else if (focus === "name" || isFocusLost()) focusName();
  });
  useLayoutEffect(() => {
    onDrawn();
  }, [isReady, code, isOne, panes]);

  // What has gone from the list gives way to the next one, and that gets the focus.
  useInboxFocus(page, isAsked, () => !isGone && focusName());

  return {
    items,
    isReady,
    code,
    open,
    isOne,
    isUnknown,
    lastCode,
    list,
    heading,
    openRow,
    step,
    hasStep: (by: 1 | -1) => code !== null && stepFrom(items, code, by) !== null,
    close,
    /** The end of a double click, or a press that was meant for the one before. */
    isStray: (detail: number) => isGone || detail > 1 || performance.now() - openedAt.current < STRAY_MS,
  };
}
