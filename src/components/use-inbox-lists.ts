"use client";

import { useState } from "react";
import type { Known } from "@/lib/answers";
import type { DomainRequest, WaitingEntry } from "@/lib/api";
import { becameWords, groupsWith, itemsOf, theirGroups, waitingGroups, type InboxGroup, type InboxItem, type InboxShow, type InboxTab } from "@/lib/inbox";
import { DOMAINS, WAITLIST } from "@/lib/questions";
import { useAnswer } from "./use-answer";
import { useNow } from "./use-now";

/** One of the two lists that the Inbox is made of. */
export type InboxSource = (Known<WaitingEntry[]> | Known<DomainRequest[]>) & { name: string; reload: () => void };

export type InboxLists = ReturnType<typeof useInboxLists>;

/** What Dan has settled here. `isOver`: its list was read again since, and from then on it is as the cloud says. The same person can ask again. */
type Settled = { code: string; kind: InboxItem["kind"]; readAt: number | null; isOver: boolean };

/**
 * The people and the domains as one list, or as what is known of it. Whatever
 * Dan settles leaves it at once, and not only when the cloud has answered again.
 */
export function useInboxLists() {
  const waitlist = useAnswer(WAITLIST);
  const domains = useAnswer(DOMAINS);
  const now = useNow();
  const [settled, setSettled] = useState<Settled[]>([]);

  const known = { waitlist: waitlist.data ?? null, domains: domains.data ?? null };
  const requests: InboxSource = { ...waitlist, name: "join requests" };
  const own: InboxSource = { ...domains, name: "domains" };
  const listOf = ({ kind }: Pick<InboxItem, "kind">) => (kind === "person" ? requests : own);

  const isReadSince = (one: Settled) => !listOf(one).old && listOf(one).readAt !== one.readAt;
  if (settled.some((one) => !one.isOver && isReadSince(one))) setSettled(settled.map((one) => (isReadSince(one) ? { ...one, isOver: true } : one)));
  const isLeftOut = (item: InboxItem) => settled.some((one) => one.code === item.code && !one.isOver);
  const whole: Record<InboxShow, InboxGroup[]> = { waiting: waitingGroups(known), theirs: theirGroups(known, now) };
  const without = (groups: InboxGroup[]) => (settled.length > 0 ? groupsWith(groups, (item) => !isLeftOut(item)) : groups);

  /** The lists that a tab is made of. */
  const on = (tab: InboxTab) => (tab === "all" ? [own, requests] : tab === "requests" ? [requests] : [own]);

  return {
    now,
    on,
    groups: { waiting: without(whole.waiting), theirs: without(whole.theirs) } satisfies Record<InboxShow, InboxGroup[]>,
    /** Both were read. Without that no number is right. */
    isWhole: waitlist.data !== undefined && domains.data !== undefined,
    /** What could not be read at all. */
    missing: on("all").filter((source) => source.problem !== null && source.data === undefined),
    /** Dan has just settled it. */
    settle(item: InboxItem) {
      setSettled((before) => [...before.filter((one) => one.code !== item.code), { code: item.code, kind: item.kind, readAt: listOf(item).readAt, isOver: false }]);
    },
    wasSettled: (code: string) => settled.some((one) => one.code === code),
    /** What became of one that Dan did not settle here, in words. */
    became: (item: InboxItem) => becameWords(item, known),
    /** Where an item is now, on any tab. */
    placeOf(code: string): { show: InboxShow; item: InboxItem } | null {
      for (const show of ["waiting", "theirs"] as const) {
        const item = itemsOf(whole[show]).find((one) => one.code === code);
        if (item) return { show, item };
      }
      return null;
    },
  };
}
