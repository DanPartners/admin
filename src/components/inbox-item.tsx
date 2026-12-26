"use client";

import { Mail } from "lucide-react";
import type { Ref } from "react";
import { questionsFor } from "@/lib/ai/questions";
import { itemSubject, itemTag, itemTitle, itemTop, mailLink, type DomainItem, type InboxItem, type PersonItem } from "@/lib/inbox";
import { personMark, waitsForDan } from "@/lib/person";
import { useAdmin } from "./admin-context";
import { useAskAi } from "./ask-ai";
import { askActions, AskAiQuestion } from "./ask-ai-question";
import { Breaks } from "./breaks";
import { buttonClass } from "./button-style";
import { CopyButton } from "./copy-button";
import { DomainAdvice, DomainButtons, DomainCauses, DomainRecord, DomainShop, DomainState } from "./domain-parts";
import { MoreMenu } from "./more-menu";
import { PersonEmail, PersonMain, personMore, PersonSent, PersonWay, PersonWords } from "./person-parts";
import { Pill } from "./ui";
import { useNow } from "./use-now";

type Heading = { /** The name of what is open: the focus goes to it. */ headingRef: Ref<HTMLHeadingElement> };

/** All of an open item but its buttons, which stay at the foot of it (`ItemButtons`). */
export function ItemBody({ item, headingRef }: { item: InboxItem } & Heading) {
  return item.kind === "person" ? <JoinRequest item={item} headingRef={headingRef} /> : <OwnDomain item={item} headingRef={headingRef} />;
}

/** Somebody who wants to join: who they are, what they wrote, and the way so far. */
function JoinRequest({ item, headingRef }: { item: PersonItem } & Heading) {
  const now = useNow();
  const { entry } = item;
  const mark = personMark(entry, now);
  const heading = (
    <h2 ref={headingRef} tabIndex={-1}>
      <Breaks text={itemTitle(item)} />
    </h2>
  );
  return (
    <div className="inbox-item-in" data-testid="join-request" data-email={entry.email}>
      <p className="inbox-top">
        <Pill>{itemTag(item)}</Pill>
        {/* Of somebody who waits, the time beside it says the same. */}
        {waitsForDan(entry) ? null : <Pill tone={mark.tone}>{mark.text}</Pill>}
        <span className="meta">{itemTop(item, now)}</span>
      </p>
      {itemTitle(item) === entry.email ? (
        <div className="inbox-name">
          {heading}
          <CopyButton value={entry.email} what="the email" size="sm" />
        </div>
      ) : (
        <>
          {heading}
          <PersonEmail entry={entry} />
        </>
      )}
      <PersonSent entry={entry} />
      <PersonWords entry={entry} />
      <section className="inbox-part">
        <h3>The way so far</h3>
        {/* Nobody in the Inbox has a shop. */}
        <PersonWay entry={entry} shop={null} />
      </section>
    </div>
  );
}

function OwnDomain({ item, headingRef }: { item: DomainItem } & Heading) {
  const now = useNow();
  const { request } = item;
  const { domain, status } = request;
  return (
    <div className="inbox-item-in" data-testid="domain-request" data-domain={domain} data-status={status}>
      <p className="inbox-top">
        <Pill>{itemTag(item)}</Pill>
        <DomainState request={request} />
        <span className="meta">{itemTop(item, now)}</span>
      </p>
      <div className="inbox-name">
        <h2 ref={headingRef} tabIndex={-1} data-testid="domain-name">
          <Breaks text={itemTitle(item)} />
        </h2>
        <CopyButton value={domain} what="the domain" size="sm" />
      </div>
      <DomainShop request={request} />
      <DomainAdvice item={item} />
      {/* Nobody looks for the record of a removed or a refused one any more. */}
      {status === "waiting" || status === "ready" ? (
        <DomainRecord request={request}>
          {questionsFor(itemSubject(item)).map((question) => (
            <AskAiQuestion key={question.label} question={question} size="sm" />
          ))}
        </DomainRecord>
      ) : null}
      {status === "waiting" ? <DomainCauses request={request} /> : null}
    </div>
  );
}

/** What can be done with an open item, for the bar at its foot. */
export function ItemButtons({ item }: { item: InboxItem }) {
  return item.kind === "person" ? <PersonButtons item={item} /> : <DomainButtons item={item} />;
}

function PersonButtons({ item }: { item: PersonItem }) {
  const { actions } = useAdmin();
  const askAi = useAskAi();
  const { entry } = item;
  return (
    <>
      <PersonMain entry={entry} />
      <a href={mailLink(entry.email)} className={buttonClass()} data-testid="write">
        <Mail size={16} aria-hidden />
        Write to them
      </a>
      <MoreMenu label={`More for ${entry.email}`} actions={personMore(entry, { shop: null, ask: actions.ask, questions: askActions(askAi, questionsFor(itemSubject(item))) })} className="inbox-more" />
    </>
  );
}
