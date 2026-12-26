"use client";

import { ExternalLink, Plug } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { DomainRequest } from "@/lib/api";
import { ago, dnsCompany, domainFoundWords, planWords } from "@/lib/format";
import { domainMark, neverConnected, onPro, recordCauses, recordForOwner, staysFor, type DomainItem } from "@/lib/inbox";
import { notices } from "@/lib/notices";
import { shopPath } from "@/lib/shop";
import type { MenuAction } from "./action-menu";
import { useAdmin } from "./admin-context";
import { connectDomain, doneInVercel, refuseTheDomain, VercelSteps } from "./asks";
import { Breaks } from "./breaks";
import { buttonClass, type ButtonTone } from "./button-style";
import { CopyButton } from "./copy-button";
import { MoreMenu } from "./more-menu";
import { Button, Pill } from "./ui";
import { useNow } from "./use-now";

/*
 * An owner's own domain (DAN-52 part B, DAN-123): the owner adds one record
 * where the domain's DNS is managed, the cloud looks for it every five minutes,
 * and once it is there Dan adds the domain in Vercel and connects it here.
 */

/** Where it is on that way. */
export function DomainState({ request }: { request: DomainRequest }) {
  const mark = domainMark(request);
  return (
    <Pill tone={mark.tone} testId="domain-status">
      {mark.text}
    </Pill>
  );
}

/** Whose it is, and the plan that decides if the cloud connects it. */
export function DomainShop({ request }: { request: DomainRequest }) {
  return (
    <p className="inbox-shop">
      <Link href={shopPath({ id: request.shop, addressName: request.addressName })} className="inline-link" data-testid="domain-shop">
        {request.shopName}
      </Link>{" "}
      <Pill>{planWords(onPro(request) ? "PRO" : "BASIC")}</Pill>
    </p>
  );
}

/** What there is to do, or what is in the way of it. */
export function DomainAdvice({ item }: { item: DomainItem }) {
  const { request } = item;
  const why = staysFor(item);
  if (why) {
    return (
      <p className="notice-warn" data-testid="domain-stays">
        {why}, so leave it in Vercel. Press Done to clear only the removed one from this list.
      </p>
    );
  }
  switch (request.status) {
    case "removed":
      return neverConnected(request) ? (
        <p>
          Its owner removed it before it was connected. If you had added it to the ordering site&apos;s project in Vercel (Settings, Domains), take it out there. Then mark it done.
        </p>
      ) : (
        <p>
          Its owner removed it, and it stopped working in Dan at once. Take it out of the ordering site&apos;s project in Vercel (Settings, Domains), then mark it done.
        </p>
      );
    case "refused":
      return (
        <div className="inbox-said">
          <p className="meta">Your reason, which the owner reads in Settings, Domain</p>
          <blockquote data-testid="domain-reason">{request.reason}</blockquote>
        </div>
      );
    case "ready":
    case "waiting":
      if (!onPro(request)) {
        return (
          <p className="notice-warn" data-testid="domain-on-basic">
            The shop is on Dan Basic now, so the cloud refuses to connect it. Leave it here until the shop is on Dan Pro again, or refuse it.
          </p>
        );
      }
      return request.status === "ready" ? (
        <section className="inbox-part">
          <h3>Before you connect it</h3>
          <VercelSteps />
        </section>
      ) : null;
    default:
      return null;
  }
}

/** The one record that the owner adds, each part to copy, and what the cloud saw of it last. */
export function DomainRecord({ request, children }: { request: DomainRequest; /** Under the last check: a question about it. */ children?: ReactNode }) {
  const now = useNow();
  const found = domainFoundWords(request) || "Points at Dan.";
  const parts = [
    { name: "Type", value: request.recordType },
    { name: "Name", value: request.recordName },
    { name: "Value", value: request.recordValue },
  ];
  return (
    <section className="inbox-part">
      <h3>Its record</h3>
      <dl className="inbox-record" data-testid="domain-record">
        {parts.map(({ name, value }) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>
              <span>
                <Breaks text={value} />
              </span>
              <CopyButton bare value={value} what={`the ${name.toLowerCase()}`} />
            </dd>
          </div>
        ))}
      </dl>
      <dl className="facts">
        <div>
          <dt>Who runs its DNS</dt>
          <dd>
            <Breaks text={dnsCompany(request)} />
          </dd>
        </div>
        <div>
          <dt>The cloud&apos;s last check</dt>
          <dd data-testid="domain-found">
            <Breaks text={found} /> {request.checkedAt ? <span className="meta whitespace-nowrap">{ago(request.checkedAt, now)}</span> : null}
          </dd>
        </div>
      </dl>
      {children}
    </section>
  );
}

/** For a call with an owner who says that the record is there. */
export function DomainCauses({ request }: { request: DomainRequest }) {
  return (
    <section className="inbox-part">
      <h3>If the owner has added it already</h3>
      <ul className="inbox-causes" data-testid="domain-causes">
        {recordCauses(request).map((cause) => (
          <li key={cause}>
            <Breaks text={cause} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Vercel has no address that leads to one domain, so its name is copied to look
 * for it there. A plain link opens the tab: no browser blocks that.
 */
function CopyAndOpen({ domain, tone, onOpened }: { domain: string; tone: ButtonTone; onOpened: () => void }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(domain);
    } catch {
      notices.say(`${domain} was not copied. Copy it beside its name.`, { tone: "bad" });
    }
  }
  return (
    <a
      href="https://vercel.com"
      target="_blank"
      rel="noopener noreferrer"
      className={buttonClass(tone)}
      onClick={() => {
        void copy();
        onOpened();
      }}
      data-testid="open-vercel"
    >
      Copy the domain and open Vercel
      <ExternalLink size={16} aria-hidden />
    </a>
  );
}

/** What can be done with it now. The red one is the next step: first Vercel, and once that was opened what comes after it. */
export function DomainButtons({ item }: { item: DomainItem }) {
  const { request } = item;
  const { actions } = useAdmin();
  const [isOpened, setOpened] = useState(false);

  const connect = () => actions.ask(connectDomain(request));
  const anyway: MenuAction[] = [{ label: "Connect anyway", icon: Plug, onChoose: connect, testId: "connect-domain" }];
  const refuse = (
    <Button onClick={() => actions.ask(refuseTheDomain(request))} data-testid="refuse-domain">
      Refuse
    </Button>
  );
  /** Vercel, then `next`: whichever is the next step comes first and is red. */
  const viaVercel = (words: string, testId: string, onClick: () => void, rest: ReactNode = null) => {
    const open = <CopyAndOpen key="open" domain={request.domain} tone={isOpened ? "neutral" : "accent"} onOpened={() => setOpened(true)} />;
    const next = (
      <div key="next" className="inbox-pair">
        <Button variant={isOpened ? "accent" : "neutral"} onClick={onClick} data-testid={testId}>
          {words}
        </Button>
        {rest}
      </div>
    );
    return isOpened ? [next, open] : [open, next];
  };

  switch (request.status) {
    case "ready":
      return onPro(request) ? viaVercel("Connect", "connect-domain", connect, refuse) : refuse;
    case "waiting":
      return (
        <>
          <CopyButton value={recordForOwner(request)} label="Copy the record for the owner" tone="accent" data-testid="copy-record" />
          {/* The cloud connects none for a shop on Dan Basic. */}
          {onPro(request) ? (
            <div className="inbox-pair">
              {refuse}
              <MoreMenu label={`More for ${request.domain}`} actions={anyway} className="inbox-more" />
            </div>
          ) : (
            refuse
          )}
        </>
      );
    case "removed":
      if (staysFor(item)) {
        return (
          <Button variant="accent" onClick={() => actions.ask(doneInVercel(item))} data-testid="clear-domain">
            Done, it stays in Vercel
          </Button>
        );
      }
      return viaVercel("Done, out of Vercel", "clear-domain", () => actions.ask(doneInVercel(item)));
    case "refused":
      return <p className="inbox-state">Nothing to do here. Its owner can add it again once it is put right.</p>;
    default:
      return null;
  }
}
