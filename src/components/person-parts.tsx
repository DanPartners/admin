"use client";

import { Copy, Store, UserMinus } from "lucide-react";
import Link from "next/link";
import type { Action } from "@/lib/action";
import type { Shop, WaitingAnswers, WaitingEntry } from "@/lib/api";
import { copyAndSay } from "@/lib/copy";
import { shortDay, when } from "@/lib/format";
import { mailLink, personWay } from "@/lib/inbox";
import { formAfterWords, noWords } from "@/lib/person";
import { inviteKey } from "@/lib/sent-links";
import { shopPath } from "@/lib/shop";
import type { MenuAction } from "./action-menu";
import { useAdmin } from "./admin-context";
import { inviteFor, takeOffTheList } from "./asks";
import { Breaks } from "./breaks";
import { CopyButton } from "./copy-button";
import { SentLinkLine } from "./sent-link";
import { Button, Folded } from "./ui";
import { useNow } from "./use-now";

/*
 * What there is to say of somebody on the list, and to do for them, in the
 * Inbox and on their own page. None of it knows which of the two it is on.
 */

/** The shop they made, once it has been read. */
type TheirShop = Pick<Shop, "id" | "name" | "addressName" | "status" | "createdAt"> | null | undefined;

/** Its page here, also before the shop has been read. */
const pathOf = (shopId: string, shop: TheirShop): string => (shop ? shopPath(shop) : `/shops/${encodeURIComponent(shopId)}`);

/** Their address: a press starts a mail to them in Dan's own email app. */
export function PersonEmail({ entry }: { entry: WaitingEntry }) {
  return (
    <div className="inbox-from">
      <a href={mailLink(entry.email)} className="inline-link" data-testid="person-email">
        <Breaks text={entry.email} />
      </a>
      <CopyButton value={entry.email} what="the email" size="sm" />
    </div>
  );
}

/** "Invite emailed at 18:42", with the link to copy when they say that it has not come. Not once they have used it. */
export function PersonSent({ entry }: { entry: WaitingEntry }) {
  return entry.invitedAt && !entry.shopId ? <SentLinkLine of={inviteKey(entry.email)} name="Invite" newestAt={entry.invitedAt} /> : null;
}

/** What they wrote, newest first. A stranger typed it: always plain text, in which nothing is a link. */
export function PersonWords({ entry }: { entry: WaitingEntry }) {
  const now = useNow();
  const [latest, ...earlier] = entry.answers;
  const later = formAfterWords(entry);
  return (
    <div className="inbox-answers">
      {later ? (
        <p className="meta" data-testid="form-again">
          They sent the form again on {shortDay(later.at, now)}
          {later.isFull ? ". Anything they wrote then was not kept." : ", with only their email."}
        </p>
      ) : null}
      {latest ? <Answers said={latest} at={later || earlier.length > 0 ? latest.at : null} /> : <p className="meta">{noWords(entry)}</p>}
      {earlier.length > 0 ? (
        <Folded summary={earlier.length === 1 ? "What they wrote before that" : `What they wrote before that, ${earlier.length} times`} testId="answers-earlier">
          <div className="inbox-earlier">
            {earlier.map((said) => (
              <Answers key={said.at} said={said} at={said.at} withShop />
            ))}
          </div>
        </Folded>
      ) : null}
    </div>
  );
}

/** The form as they sent it once: the message, and under it only what they answered. */
function Answers({
  said,
  at,
  withShop = false,
}: {
  said: WaitingAnswers;
  /** Said when there is more than one. */
  at: string | null;
  /** The name and the kind of the shop, which for the newest stand over it. */
  withShop?: boolean;
}) {
  const facts = [
    { name: "Shop", answer: withShop ? [said.shopName.trim(), said.shopType.trim()].filter(Boolean).join(", ") : "" },
    { name: "Till or POS now", answer: said.pos.trim() },
    { name: "Would like", answer: said.services.join(", ") },
    { name: "Heard of Dan from", answer: said.heardFrom.trim() },
  ].filter(({ answer }) => answer);
  const message = said.message.trim();
  return (
    <div className="inbox-said" data-testid="answers">
      {at ? <p className="meta">{when(at)}</p> : null}
      {message ? <blockquote>{message}</blockquote> : facts.length === 0 ? <p className="meta">No message, and no other answers.</p> : null}
      {facts.length > 0 ? (
        <dl className="facts">
          {facts.map(({ name, answer }) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{answer}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}

/** How they came to a shop, or how far they have come. The red dot is where they are now. */
export function PersonWay({ entry, shop }: { entry: WaitingEntry; shop: TheirShop }) {
  const way = personWay(entry, useNow());
  const here = way.findLastIndex((step) => !step.isAhead);
  return (
    <ol className="time-line is-way" data-testid="person-way">
      {way.map((step, index) => (
        <li key={step.text} data-ahead={step.isAhead || undefined} aria-current={index === here ? "step" : undefined}>
          <strong>{step.isShop && shop?.status === "closed" ? "Has a suspended shop" : step.text}</strong>
          {step.isShop && entry.shopId ? (
            <span>
              <Link href={pathOf(entry.shopId, shop)} className="inline-link">
                {shop?.name ?? "See the shop"}
              </Link>
              {shop ? <span className="meta">, made {when(shop.createdAt)}</span> : null}
            </span>
          ) : step.at ? (
            <span className="meta">{when(step.at)}</span>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

/** The one thing to do for them. Nothing for somebody who has a shop, suspended or not. */
export function PersonMain({ entry }: { entry: WaitingEntry }) {
  const { actions } = useAdmin();
  if (entry.shopId) return null;
  // Whoever has had a shop has used that invite: the next is a first one again.
  const invitedAt = entry.shopRemoved ? null : entry.invitedAt;
  return (
    <Button variant="accent" onClick={() => actions.ask(inviteFor({ email: entry.email, invitedAt }))} data-testid="invite">
      {invitedAt ? "Send again" : "Invite"}
    </Button>
  );
}

/**
 * What is behind the round button with the dots. `leadsTo` is for their own
 * page, which is gone once they are off the list. `ask` is the `actions.ask` of
 * the page, because this is no component and cannot look for it.
 */
export function personMore(
  entry: WaitingEntry,
  { shop, leadsTo, ask, questions }: { shop: TheirShop; leadsTo?: string; ask: (action: Action) => void; /** For Ask AI. */ questions: MenuAction[] },
): MenuAction[] {
  return [
    { label: "Copy the email", icon: Copy, onChoose: () => void copyAndSay(entry.email, "The email is copied."), testId: "copy-email" },
    ...(entry.shopId ? [{ label: "See the shop", icon: Store, href: pathOf(entry.shopId, shop) }] : []),
    ...questions,
    { label: "Take off the list", icon: UserMinus, danger: true, apart: true, onChoose: () => ask(takeOffTheList(entry, leadsTo)), testId: "take-off" },
  ];
}
