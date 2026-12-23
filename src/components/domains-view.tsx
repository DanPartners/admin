"use client";

import Link from "next/link";
import { useState } from "react";
import { approveDomain, clearRemovedDomain, getDomainRequests, refuseDomain, type DomainRequest } from "@/lib/api";
import { ago, dnsCompany, domainFoundWords, domainStatusWords, planWords, refuseReason, sortDomainRequests, when } from "@/lib/format";
import { ActionButton } from "./action";
import { CopyButton, Empty, Fact, Folded, Loading, PageTitle, Pill, Problem, TextArea } from "./ui";
import { useLoad } from "./use-load";

/** The steps in Vercel before Connect: the ordering site serves the domain only once Vercel has it. */
function VercelSteps() {
  return (
    <ol className="list-decimal space-y-1 pl-5">
      <li>In Vercel, open the ordering site&apos;s project (the one with order.dan.partners), then Settings, Domains.</li>
      <li>Add the domain, for Production, with no redirect.</li>
      <li>Wait until Vercel shows it as Valid Configuration.</li>
      <li>Come back here and press Connect.</li>
    </ol>
  );
}

/** Own domains (DAN-52 part B, DAN-123): what owners on Dan Pro are connecting, for Dan to add in Vercel and connect, refuse, or clear once removed. */
export function DomainsView() {
  const { data, problem, reload, admin } = useLoad(getDomainRequests);
  const requests = data ? sortDomainRequests(data) : null;
  const count = (status: string) => requests?.filter((r) => r.status === status).length ?? 0;
  return (
    <>
      <PageTitle
        title="Own domains"
        lede="Domains owners on Dan Pro are connecting to their shops, from Settings, Domain. Ready ones point at Dan: add them in Vercel, then connect them. Removed ones have already stopped working: take them out of Vercel, then mark them done."
      />
      <Problem>{problem}</Problem>
      {requests ? (
        requests.length === 0 ? (
          <Empty testId="no-domains">No own domains to look at. An owner on Dan Pro adds one in Settings, Domain, and it is here from then on.</Empty>
        ) : (
          <>
            <p className="text-ink-soft" data-testid="domain-counts">
              {count("ready")} ready, {count("removed")} removed, {count("waiting")} waiting for DNS, {count("refused")} refused. The cloud checks each one&apos;s DNS every five minutes.
            </p>
            <div className="mb-3">
              <Folded summary="How to connect a ready domain" testId="vercel-steps">
                <div className="tile mt-1 mb-2 space-y-3 p-5">
                  <VercelSteps />
                  <p className="text-ink-soft">Connect only a domain Vercel shows as valid: Dan&apos;s check sees the DNS record, Vercel then proves it and makes its certificate.</p>
                </div>
              </Folded>
            </div>
            <ul className="space-y-4" data-testid="domain-requests">
              {requests.map((request) => (
                <DomainCard
                  key={`${request.shop}-${request.domain}-${request.status}`}
                  request={request}
                  addedAgain={request.status === "removed" && requests.some((other) => other.shop === request.shop && other.domain === request.domain && other.status !== "removed")}
                  token={admin.token}
                  reload={reload}
                />
              ))}
            </ul>
          </>
        )
      ) : problem ? null : (
        <Loading />
      )}
    </>
  );
}

/** `addedAgain`: a removed domain its owner has added again, which may as well stay in Vercel. */
function DomainCard({ request, addedAgain, token, reload }: { request: DomainRequest; addedAgain: boolean; token: string; reload: () => void }) {
  const status = domainStatusWords(request.status);
  const found = domainFoundWords(request);
  const open = request.status === "waiting" || request.status === "ready";
  const onBasic = request.plan !== "pro";
  const address = request.addressName ?? request.shop;
  return (
    <li className="section-card" data-testid="domain-request" data-domain={request.domain} data-status={request.status}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="type-sub break-all" data-testid="domain-name">
          {request.domain}
        </h2>
        <Pill tone={status.tone} testId="domain-status">
          {status.text}
        </Pill>
        <CopyButton size="sm" value={request.domain} name={request.domain} />
      </div>
      <p className="mt-1">
        <Link href={`/shops/${encodeURIComponent(address)}`} className="text-link font-medium">
          {request.shopName}
        </Link>{" "}
        <span className="text-ink-soft">
          · <span className="font-mono text-sm">{address}</span> · {planWords(request.plan === "pro" ? "PRO" : "BASIC")}
        </span>
      </p>
      {addedAgain ? (
        <p className="mt-3 notice-warn" data-testid="domain-added-again">
          Its owner has added it again: leave it in Vercel. Connecting the new one clears this, or press Done.
        </p>
      ) : null}
      {onBasic && open ? (
        <p className="mt-3 notice-bad" data-testid="domain-on-basic">
          The shop is on Dan Basic now: the cloud refuses to connect it until the shop is on Dan Pro again.
        </p>
      ) : null}

      <dl className="mt-3">
        <Fact label="Record">
          <span className="font-mono text-sm" data-testid="domain-record">
            {request.recordType} {request.recordName} {request.recordValue}
          </span>
        </Fact>
        <Fact label="DNS company">{dnsCompany(request)}</Fact>
        {open ? (
          <Fact label="Last check">
            <span data-testid="domain-found">
              {found || "Points at Dan."} {request.checkedAt ? <span className="text-ink-soft">({ago(request.checkedAt)})</span> : null}
            </span>
          </Fact>
        ) : null}
        <Fact label="Added">{when(request.requestedAt)}</Fact>
        {request.removedAt ? <Fact label="Removed">{when(request.removedAt)}</Fact> : null}
        {request.reason ? (
          <Fact label="Reason">
            <span data-testid="domain-reason">{request.reason}</span>
          </Fact>
        ) : null}
      </dl>

      {open || request.status === "removed" ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {open ? (
            <>
              <ActionButton
                label="Connect"
                variant={request.status === "ready" ? "accent" : "neutral"}
                title={`Connect ${request.domain}?`}
                body={
                  <>
                    {request.status === "waiting" ? (
                      <p className="notice-warn" data-testid="connect-waiting">
                        The cloud has not seen the record point at Dan yet.{found ? ` Its last check: ${found}` : ""} Connect only if Vercel already shows the domain as valid.
                      </p>
                    ) : null}
                    <p>
                      {request.shopName} then takes orders at {request.domain} at once, and its owner can make it the main address. Before you connect it:
                    </p>
                    <VercelSteps />
                    <p>It is recorded in the activity log.</p>
                  </>
                }
                confirm="Connect it"
                run={async () => void (await approveDomain(token, request.shop, request.domain))}
                onDone={reload}
                testId="connect-domain"
              />
              <RefuseButton request={request} token={token} reload={reload} />
            </>
          ) : (
            <ActionButton
              label="Done, out of Vercel"
              variant="accent"
              title={`Is ${request.domain} out of Vercel?`}
              body={
                <p>
                  {request.shopName}&apos;s owner removed {request.domain}, and it stopped working in Dan at once. Take it out of the ordering site&apos;s Vercel project (Settings, Domains), then mark it done here. It leaves this list, and it is recorded
                  in the activity log.
                </p>
              }
              confirm="It is out of Vercel"
              run={async () => void (await clearRemovedDomain(token, request.shop, request.domain))}
              onDone={reload}
              testId="clear-domain"
            />
          )}
        </div>
      ) : null}
    </li>
  );
}

/** Refuse, with a reason the owner reads in Settings, Domain. They can add the domain again once it is put right. */
function RefuseButton({ request, token, reload }: { request: DomainRequest; token: string; reload: () => void }) {
  const [text, setText] = useState("");
  const reason = refuseReason(text);
  return (
    <ActionButton
      label="Refuse"
      danger
      title={`Refuse ${request.domain}?`}
      body={
        <>
          <p>The owner reads your reason in Settings, Domain, and can add the domain again once it is put right. It is recorded in the activity log.</p>
          <TextArea label="Reason" hint="Up to 300 characters, in words the owner understands." maxLength={300} value={text} onChange={(e) => setText(e.target.value)} placeholder="This domain belongs to another business." data-testid="refuse-reason" />
        </>
      }
      confirm="Refuse it"
      run={async () => {
        if (!reason) throw new Error("Give a reason the owner can read.");
        await refuseDomain(token, request.shop, request.domain, reason);
      }}
      onDone={() => {
        setText("");
        reload();
      }}
      testId="refuse-domain"
    />
  );
}
