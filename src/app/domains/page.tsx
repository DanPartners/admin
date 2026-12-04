"use client";

import Link from "next/link";
import { useState } from "react";
import { approveDomain, clearRemovedDomain, getDomainRequests, refuseDomain, type DomainRequest } from "@/lib/api";
import { ago, dnsCompany, domainFoundWords, domainStatusWords, planWords, refuseReason, sortDomainRequests, when } from "@/lib/format";
import { ActionButton } from "@/components/action";
import { Button, PageTitle, Pill, Problem } from "@/components/ui";
import { useLoad } from "@/components/use-load";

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
export default function DomainsPage() {
  const { data, problem, reload, admin } = useLoad(getDomainRequests);
  const requests = data ? sortDomainRequests(data) : null;
  const count = (status: string) => requests?.filter((r) => r.status === status).length ?? 0;
  return (
    <>
      <PageTitle
        title="Own domains"
        lede="Domains owners on Dan Pro are connecting to their shops, from Settings, Domain. The cloud checks each one's DNS every five minutes. Ready ones point at Dan: add them in Vercel, then connect them. Removed ones have already stopped working: take them out of Vercel, then mark them done."
      />
      <Problem>{problem}</Problem>
      {requests ? (
        <>
          <section className="mb-6 border border-rule bg-paper-raised p-4 text-sm" data-testid="vercel-steps">
            <h2 className="mb-2 font-display text-lg font-medium">Connecting a ready domain</h2>
            <VercelSteps />
            <p className="mt-2 text-ink-soft">Connect only a domain Vercel shows as valid: Dan&apos;s check sees the DNS record, Vercel then proves it and makes its certificate.</p>
          </section>
          {requests.length === 0 ? (
            <p className="text-ink-soft" data-testid="no-domains">
              No own domains to look at. Owners on Dan Pro add them in Settings, Domain.
            </p>
          ) : (
            <>
              <p className="mb-3 text-sm text-ink-soft" data-testid="domain-counts">
                {count("ready")} ready, {count("removed")} removed, {count("waiting")} waiting for DNS, {count("refused")} refused.
              </p>
              <ul className="space-y-3" data-testid="domain-requests">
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
          )}
        </>
      ) : problem ? null : (
        <p className="text-ink-soft">Loading…</p>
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
    <li className="border border-rule bg-paper-raised p-4" data-testid="domain-request" data-domain={request.domain} data-status={request.status}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-mono text-base font-medium break-all" data-testid="domain-name">
          {request.domain}
        </span>
        <Button className="min-h-8! px-2! text-xs" onClick={() => void navigator.clipboard?.writeText(request.domain)} aria-label={`Copy ${request.domain}`}>
          Copy
        </Button>
        <Pill tone={status.tone} testId="domain-status">
          {status.text}
        </Pill>
      </div>
      <p className="mt-1 text-sm">
        <Link href={`/shops/${encodeURIComponent(address)}`} className="font-display font-medium underline-offset-2 hover:underline">
          {request.shopName}
        </Link>{" "}
        <span className="font-mono text-xs text-ink-soft">{address}</span> <span className="text-ink-soft">· {planWords(request.plan === "pro" ? "PRO" : "BASIC")}</span>
      </p>
      {addedAgain ? (
        <p className="mt-1 text-sm text-warn" data-testid="domain-added-again">
          Its owner has added it again: leave it in Vercel. Connecting the new one clears this, or press Done.
        </p>
      ) : null}
      {onBasic && open ? (
        <p className="mt-1 text-sm text-accent" data-testid="domain-on-basic">
          The shop is on Dan Basic now: the cloud refuses to connect it until the shop is on Dan Pro again.
        </p>
      ) : null}

      <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_minmax(0,1fr)]">
        <dt className="text-ink-soft">Record</dt>
        <dd className="font-mono text-xs break-all" data-testid="domain-record">
          {request.recordType} {request.recordName} {request.recordValue}
        </dd>
        <dt className="text-ink-soft">DNS company</dt>
        <dd>{dnsCompany(request)}</dd>
        {open ? (
          <>
            <dt className="text-ink-soft">Last check</dt>
            <dd data-testid="domain-found">
              {found || "Points at Dan."} {request.checkedAt ? <span className="text-ink-soft">({ago(request.checkedAt)})</span> : null}
            </dd>
          </>
        ) : null}
        <dt className="text-ink-soft">Added</dt>
        <dd>{when(request.requestedAt)}</dd>
        {request.removedAt ? (
          <>
            <dt className="text-ink-soft">Removed</dt>
            <dd>{when(request.removedAt)}</dd>
          </>
        ) : null}
        {request.reason ? (
          <>
            <dt className="text-ink-soft">Reason</dt>
            <dd data-testid="domain-reason">{request.reason}</dd>
          </>
        ) : null}
      </dl>

      {open || request.status === "removed" ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {open ? (
            <>
              <ActionButton
                label="Connect"
                variant="ink"
                title={`Connect ${request.domain}?`}
                body={
                  <>
                    {request.status === "waiting" ? (
                      <p className="mb-2 border-l-4 border-warn pl-3" data-testid="connect-waiting">
                        The cloud has not seen the record point at Dan yet.{found ? ` Its last check: ${found}` : ""} Connect only if Vercel already shows the domain as valid.
                      </p>
                    ) : null}
                    <p className="mb-2">
                      {request.shopName} then takes orders at {request.domain} at once, and its owner can make it the main address. Before you connect it:
                    </p>
                    <VercelSteps />
                    <p className="mt-2">It is recorded in the activity log.</p>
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
              variant="ink"
              title={`Is ${request.domain} out of Vercel?`}
              body={
                <p>
                  {request.shopName}&apos;s owner removed {request.domain}, and it stopped working in Dan at once. Take it out of the ordering site&apos;s Vercel project (Settings, Domains), then mark it done here. It leaves this list,
                  and it is recorded in the activity log.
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
      variant="danger"
      title={`Refuse ${request.domain}?`}
      body={
        <>
          <p className="mb-2">The owner reads your reason in Settings, Domain, and can add the domain again once it is put right. It is recorded in the activity log.</p>
          <label className="block text-sm">
            Reason
            <textarea
              className="mt-1 block w-full border border-rule bg-paper-raised px-2 py-1.5"
              rows={3}
              maxLength={300}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="This domain belongs to another business."
              data-testid="refuse-reason"
            />
            <span className="text-xs text-ink-soft">Up to 300 characters, in words the owner understands.</span>
          </label>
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
