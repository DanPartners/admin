"use client";

import { Mail } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { questionsFor } from "@/lib/ai/questions";
import type { NamedSubject } from "@/lib/ai/subject";
import { itemTag, mailLink, personItem } from "@/lib/inbox";
import { listMemory } from "@/lib/list-memory";
import { askedWords, nameOf, peopleOf, personCode, standingOf, type OwnedShop } from "@/lib/person";
import { SHOPS, WAITLIST } from "@/lib/questions";
import { personHit } from "@/lib/search";
import { shopPath } from "@/lib/shop";
import { useAdmin } from "./admin-context";
import { useAskAbout, useAskAi } from "./ask-ai";
import { askActions, AskAiQuestion } from "./ask-ai-question";
import { buttonClass } from "./button-style";
import { Bones, Card } from "./card";
import { Head } from "./head";
import { LoadError } from "./load-error";
import { MoreMenu } from "./more-menu";
import { PersonEmail, PersonMain, personMore, PersonSent, PersonWay, PersonWords } from "./person-parts";
import { useOpened } from "./quick-search";
import { ReadAt } from "./read-at";
import { Pill } from "./ui";
import { useAnswer } from "./use-answer";
import { useIsCut } from "./use-is-cut";
import { useNow } from "./use-now";
import { useTitle } from "./use-title";

const BACK = { href: "/people", label: "People" };

/**
 * Somebody on the waiting list: how far they are, what they wrote, and what Dan
 * can do for them (DAN-227). The address has a code for them and never their
 * email, so the list has to be read before it is known whose page this is.
 */
export function PersonView({ code }: { code: string }) {
  const { actions } = useAdmin();
  const now = useNow();
  const waitlist = useAnswer(WAITLIST);
  const shops = useAnswer(SHOPS);
  const person = peopleOf(waitlist.data ?? [], shops.data ?? []).find(({ email }) => personCode(email) === code);
  const { entry, shop } = person ?? { entry: null, shop: null };
  // The shops say what an owner is called, and whether somebody who is off the list has one.
  const parts = entry && !entry.shopId ? [waitlist] : [waitlist, shops];
  const isRead = parts.every(({ data, problem }) => data || problem);
  const name = person?.entry && isRead ? nameOf(person) : "";
  const title = useIsCut<HTMLHeadingElement>(name);
  // Never their email, which the browser would keep.
  useTitle(name.includes("@") ? null : name);
  useOpened(entry && isRead ? personHit(entry, shops.data ?? [], now) : null);
  const askAi = useAskAi();
  const subject: NamedSubject | null = entry && isRead ? { kind: "person", id: code, name } : null;
  useAskAbout(subject);
  const [look, ...otherQuestions] = subject ? questionsFor(subject) : [];
  useEffect(() => {
    if (entry) listMemory.open("/people", code);
  }, [entry, code]);

  const failed = parts.filter(({ problem }) => problem !== null);
  const problem =
    failed.length > 0 ? (
      <LoadError busy={failed.some(({ busy }) => busy)} onRetry={() => failed.forEach(({ reload }) => reload())}>
        {failed[0] === waitlist ? "The waiting list" : "Their shop"} could not be read{failed[0].data ? " again" : ""}. {failed[0].problem}
      </LoadError>
    ) : null;

  if (!waitlist.data || !isRead) {
    return (
      <div className="stack">
        <Head title="A person" back={BACK} />
        {waitlist.data || !waitlist.problem ? (
          <Card>
            <Bones rows={6} />
          </Card>
        ) : (
          problem
        )}
      </div>
    );
  }
  if (!entry) return <NotListed shop={shop} />;

  const standing = standingOf(entry, shop, now);
  const write = (testId: string) => (
    <a href={mailLink(entry.email)} className={buttonClass()} data-testid={testId}>
      <Mail size={16} aria-hidden />
      Write to them
    </a>
  );

  return (
    <div className="stack">
      <Head
        title={name}
        titleRef={title.ref}
        back={BACK}
        actions={
          <>
            <div className="head-wide">{write("write")}</div>
            <MoreMenu label={`More for ${name}`} actions={personMore(entry, { shop, leadsTo: listMemory.addressOf("/people"), ask: actions.ask, questions: askActions(askAi, otherQuestions) })} />
          </>
        }
      />
      {title.isCut ? (
        <p className="whole-title" aria-hidden>
          {name}
        </p>
      ) : null}
      {problem}
      <div className="record">
        <div>
          <Card title={standing.title} warn={standing.isDans} testId="person-now">
            <div className="card-body person-now">
              <p>{standing.say}</p>
              <div className="person-do">
                {entry.shopId ? (
                  <Link href={shopPath(shop ?? { id: entry.shopId, addressName: null })} className={buttonClass()}>
                    See the shop
                  </Link>
                ) : (
                  <PersonMain entry={entry} />
                )}
                <div className="head-narrow">{write("write-narrow")}</div>
              </div>
            </div>
            <PersonSent entry={entry} />
          </Card>
          <Card title="What they said" beside={look ? <AskAiQuestion question={look} size="sm" /> : null} testId="person-said">
            <div className="card-body person-said">
              <p className="inbox-top">
                <Pill>{itemTag(personItem(entry))}</Pill>
                <span className="meta">{askedWords(entry, now)}</span>
              </p>
              <PersonEmail entry={entry} />
              <PersonWords entry={entry} />
            </div>
          </Card>
        </div>
        <div className="record-beside">
          <Card title="The way so far">
            <PersonWay entry={entry} shop={shop} />
            <ReadAt at={waitlist.readAt} busy={parts.some(({ busy }) => busy)} onAgain={() => parts.forEach(({ reload }) => reload())} what="this person" />
          </Card>
        </div>
      </div>
    </div>
  );
}

/** Nobody on the list has this address. Their shop stays when their entry goes, so an owner's leads there. */
function NotListed({ shop }: { shop: OwnedShop | null }) {
  return (
    <div className="stack">
      <Head title="Not on the list" back={BACK} />
      <Card testId="no-person">
        <div className="card-body">
          <p>
            {shop ? (
              <>
                They are no longer on the waiting list. Their shop is{" "}
                <Link className="inline-link" href={shopPath(shop)}>
                  {shop.name}
                </Link>
                .
              </>
            ) : (
              "There is nobody on the list at this address. They were taken off it, or last sent the form more than 12 months ago, or the address is not quite right."
            )}
          </p>
          <p>
            <Link className="inline-link" href="/people">
              Go to People
            </Link>
          </p>
        </div>
      </Card>
    </div>
  );
}
