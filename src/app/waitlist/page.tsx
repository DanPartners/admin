"use client";

import { useState } from "react";
import { getWaitlist, invite } from "@/lib/api";
import { emailDeliveryWords, when } from "@/lib/format";
import { ActionButton } from "@/components/action";
import { PageTitle, Problem } from "@/components/ui";
import { useLoad } from "@/components/use-load";

const NOTE = "Works once, for 14 days. It is not shown again. Making another stops this one.";

export default function WaitlistPage() {
  const { data, problem, reload, admin } = useLoad(getWaitlist);
  const [email, setEmail] = useState("");
  const inviteFor = (to: string) => async () => {
    const made = await invite(admin.token, to);
    return { label: `Invite for ${made.email}`, value: made.link, note: NOTE, delivery: emailDeliveryWords(made.emailDelivery) };
  };
  return (
    <>
      <PageTitle title="Waiting list" lede="Who asked to join, newest first. An invite is the approval: their shop's address is live once they use it." />
      <Problem>{problem}</Problem>
      <form className="mb-6 flex flex-wrap items-end gap-2" onSubmit={(e) => e.preventDefault()}>
        <label className="text-sm">
          Invite someone not on the list
          <input className="mt-1 block w-72 border border-rule bg-paper-raised px-2 py-1.5" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="owner@example.com" data-testid="invite-email" />
        </label>
        <ActionButton
          label="Invite"
          variant="ink"
          disabled={!email.includes("@")}
          title={`Invite ${email}?`}
          body={<p>Makes a one-time link for {email} to make their shop. The cloud emails it when email sending is set up, and the link is shown here either way.</p>}
          confirm="Make the invite"
          run={inviteFor(email)}
          onDone={() => {
            setEmail("");
            reload();
          }}
          testId="invite-new"
        />
      </form>
      {data ? (
        data.length === 0 ? (
          <p className="text-ink-soft">Nobody is waiting.</p>
        ) : (
          <ul className="divide-y divide-rule border-y border-rule">
            {data.map((entry) => (
              <li key={entry.email} className="flex flex-wrap items-center gap-3 py-3" data-testid="waiting" data-email={entry.email}>
                <span className="min-w-0 flex-1">
                  <span className="block font-display font-medium">{entry.email}</span>
                  <span className="block text-xs text-ink-soft">
                    Asked {when(entry.askedAt)}
                    {entry.invitedAt ? ` · invited ${when(entry.invitedAt)}` : ""}
                    {entry.shopId ? ` · joined (${entry.shopId})` : ""}
                  </span>
                </span>
                {entry.shopId ? null : (
                  <ActionButton
                    label={entry.invitedAt ? "Send again" : "Invite"}
                    title={`Invite ${entry.email}?`}
                    body={
                      entry.invitedAt ? (
                        <p>Makes a new one-time link for {entry.email} to make their shop. The cloud emails it when email sending is set up. Their earlier link stops working.</p>
                      ) : (
                        <p>Makes a one-time link for {entry.email} to make their shop. The cloud emails it when email sending is set up, and the link is shown here either way.</p>
                      )
                    }
                    confirm={entry.invitedAt ? "Send again" : "Make the invite"}
                    run={inviteFor(entry.email)}
                    onDone={reload}
                    testId="invite"
                  />
                )}
              </li>
            ))}
          </ul>
        )
      ) : problem ? null : (
        <p className="text-ink-soft">Loading…</p>
      )}
    </>
  );
}
