"use client";

import Link from "next/link";
import { useState } from "react";
import { getWaitlist, invite, type WaitingAnswers, type WaitingEntry } from "@/lib/api";
import { emailDeliveryWords, when } from "@/lib/format";
import { wantsInvite } from "@/lib/waiting";
import { ActionButton } from "./action";
import { PlusIcon } from "./icons";
import { Empty, Loading, PageTitle, Problem, TextField } from "./ui";
import { useLoad } from "./use-load";

const NOTE = "Works once, for 14 days. It is not shown again. Making another stops this one.";

/** The waiting list (DAN-46): the people still waiting for an invite first (DAN-226), then the ones invited, then the ones who have a shop. */
export function WaitlistView() {
  const { data, problem, reload, admin } = useLoad(getWaitlist);
  const inviteFor = async (to: string) => {
    const made = await invite(admin.token, to);
    return { label: `Invite for ${made.email}`, value: made.link, note: NOTE, delivery: emailDeliveryWords(made.emailDelivery) };
  };
  const groups = [
    { key: "asked", title: "Waiting for an invite", entries: (data ?? []).filter(wantsInvite) },
    { key: "invited", title: "Invited, not joined yet", entries: (data ?? []).filter((entry) => entry.invitedAt && !entry.shopId) },
    { key: "joined", title: "Joined", entries: (data ?? []).filter((entry) => entry.shopId) },
  ];
  return (
    <>
      <PageTitle
        title="Waiting list"
        lede="Who asked to join, newest first, with what they said about their shop. An invite is the approval: their shop's address is live once they use it."
        action={data ? <InviteSomeone inviteFor={inviteFor} reload={reload} /> : null}
      />
      <Problem>{problem}</Problem>
      {data ? (
        <div className="space-y-section">
          {groups.map(({ key, title, entries }) =>
            entries.length > 0 ? (
              <section key={key} aria-labelledby={`waitlist-${key}`} data-testid={`waitlist-${key}`}>
                <h2 id={`waitlist-${key}`} className="mb-3 type-section">
                  {title} <span className="font-normal text-ink-soft tabular-nums">{entries.length}</span>
                </h2>
                <ul className="list-card">
                  {entries.map((entry) => (
                    <Entry key={entry.email} entry={entry} invite={() => inviteFor(entry.email)} reload={reload} />
                  ))}
                </ul>
              </section>
            ) : key === "asked" ? (
              <Empty key={key} testId="nobody-waiting">
                {data.length === 0 ? "Nobody has asked to join yet. Someone who fills in the form on dan.partners is here from then on." : "Nobody is waiting for an invite."}
              </Empty>
            ) : null,
          )}
        </div>
      ) : problem ? null : (
        <Loading />
      )}
    </>
  );
}

/** An invite for someone who is not on the list: a button that asks for the email (DAN-226). */
function InviteSomeone({ inviteFor, reload }: { inviteFor: (email: string) => ReturnType<React.ComponentProps<typeof ActionButton>["run"]>; reload: () => void }) {
  const [email, setEmail] = useState("");
  const to = email.trim();
  return (
    <ActionButton
      label="Invite someone"
      icon={<PlusIcon />}
      title="Invite someone"
      body={
        <>
          <p>Makes a one-time link for someone to make their shop, whether or not they are on the list. The cloud emails it when email sending is set up, and the link is shown here either way.</p>
          <TextField label="Their email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="owner@example.com" autoComplete="off" data-testid="invite-email" />
        </>
      }
      confirm="Make the invite"
      ready={/^[^@\s]+@[^@\s]+$/.test(to)}
      run={() => inviteFor(to)}
      onDone={() => {
        setEmail("");
        reload();
      }}
      testId="invite-new"
    />
  );
}

function Entry({ entry, invite, reload }: { entry: WaitingEntry; invite: React.ComponentProps<typeof ActionButton>["run"]; reload: () => void }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4" data-testid="waiting" data-email={entry.email}>
      <div className="min-w-0 flex-1 basis-56">
        <h3 className="font-semibold wrap-anywhere">{entry.email}</h3>
        <p className="type-hint text-ink-soft">
          Asked {when(entry.askedAt)}
          {entry.invitedAt ? ` · invited ${when(entry.invitedAt)}` : ""}
          {entry.shopId ? (
            <>
              {" · "}
              <Link href={`/shops/${encodeURIComponent(entry.shopId)}`} className="text-link">
                see the shop
              </Link>
            </>
          ) : null}
        </p>
      </div>
      {entry.shopId ? null : (
        <ActionButton
          label={entry.invitedAt ? "Send again" : "Invite"}
          variant={entry.invitedAt ? "neutral" : "accent"}
          title={`Invite ${entry.email}?`}
          body={
            entry.invitedAt ? (
              <p>Makes a new one-time link for {entry.email} to make their shop. The cloud emails it when email sending is set up. Their earlier link stops working.</p>
            ) : (
              <p>Makes a one-time link for {entry.email} to make their shop. The cloud emails it when email sending is set up, and the link is shown here either way.</p>
            )
          }
          confirm={entry.invitedAt ? "Send again" : "Make the invite"}
          run={invite}
          onDone={reload}
          testId="invite"
        />
      )}
      {entry.answers.map((said) => (
        <Answers key={said.at} said={said} dated={entry.answers.length > 1} />
      ))}
    </li>
  );
}

/**
 * What someone wrote about their shop (DAN-238), only what they answered. It comes from anyone at all, so it is plain
 * text: nothing in it is a link.
 */
function Answers({ said, dated }: { said: WaitingAnswers; dated: boolean }) {
  const lines = [
    ["Written", dated ? when(said.at) : ""],
    ["Shop", [said.shopName, said.shopType].filter(Boolean).join(", ")],
    ["Till or POS", said.pos],
    ["Would like", said.services.join(", ")],
    ["Heard of Dan", said.heardFrom],
    ["Message", said.message],
  ].filter(([, text]) => text);
  return (
    <dl className="tile w-full px-4 py-3" data-testid="answers">
      {lines.map(([label, text]) => (
        <div key={label} className="grid gap-x-3 py-1 sm:grid-cols-[7.5rem_minmax(0,1fr)]">
          <dt className="type-label text-ink-soft">{label}</dt>
          <dd className="max-w-read wrap-anywhere whitespace-pre-line">{text}</dd>
        </div>
      ))}
    </dl>
  );
}
