"use client";

import { useState } from "react";
import { API_URL, MCP_URL, getAiKeys, makeAiKey, revokeAiKey, type AiKey } from "@/lib/api";
import { when } from "@/lib/format";
import { ActionButton } from "./action";
import { PlusIcon } from "./icons";
import { Cell, ColumnNames, Empty, Loading, PageTitle, Pill, Problem, Section, TextField } from "./ui";
import { useLoad } from "./use-load";

/** The cloud's host name, for the network secret in a cloud session. */
const CLOUD_HOST = (() => {
  try {
    return new URL(API_URL).host;
  } catch {
    return API_URL;
  }
})();

/** One row, and the names over the columns: a grid of the same columns from laptop width. */
const COLUMNS = "lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_9rem_9rem_6rem] lg:gap-x-4";

/**
 * AI keys (DAN-116): keys that let an AI assistant use Dan's admin MCP. The
 * cloud decides what a key may do; this page makes, lists and revokes them.
 */
export function AiKeysView() {
  const { data, problem, reload, admin } = useLoad(getAiKeys);
  const working = data?.filter((key) => !key.revokedAt).length ?? 0;
  return (
    <>
      <PageTitle
        title="AI keys"
        lede="A key lets an AI assistant, such as Claude Code, do a few of these jobs for you through Dan's admin MCP. It works until you revoke it. What an assistant changes is in the activity log under the key's name."
        action={data ? <NewKey token={admin.token} reload={reload} /> : null}
      />
      <Problem>{problem}</Problem>
      {data ? (
        <div className="mb-section">
          {data.length === 0 ? (
            <Empty testId="no-ai-keys">There are no AI keys yet, so no assistant can use Dan&apos;s admin.</Empty>
          ) : (
            <>
              <ColumnNames className={COLUMNS} names={[{ name: "Key" }, { name: "Made by" }, { name: "Made" }, { name: "Last used" }]} />
              <ul className="list-card" data-testid="ai-key-list">
                {data.map((key) => (
                  <KeyRow key={key.id} aiKey={key} token={admin.token} reload={reload} />
                ))}
              </ul>
            </>
          )}
          <p className="mt-3 type-hint text-ink-soft">{working} of 20 keys working.</p>
        </div>
      ) : problem ? null : (
        <Loading />
      )}

      <div className="mt-section grid items-start gap-5 lg:grid-cols-2" data-testid="ai-key-powers">
        <Section title="What a key can do">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>List, make and remove demo shops, switch a demo&apos;s own address on or off, and make the built-in demos again.</li>
            <li>Read the overview counts, the shops (name, address, status, plan, owner email, domains, card payments, orders today) and a shop&apos;s recent orders, never a customer&apos;s details.</li>
            <li data-testid="ai-key-drafts">
              Save a menu it has read as a draft in a shop, and save translations of a Dan Pro shop&apos;s menu names as drafts. A draft changes nothing customers see: the owner checks it and publishes it in their dashboard.
            </li>
          </ul>
          <p className="mt-3 text-ink-soft">Nothing else: no deals, plans, suspending, Stripe or Uber resets, terms, invites, support sessions, the waiting list, the activity log or AI keys.</p>
        </Section>
        <Section title="How an assistant uses it">
          <p>
            The MCP address is{" "}
            <code className="font-mono text-sm break-all" data-testid="mcp-url">
              {MCP_URL}
            </code>
            , with the key in the <code className="font-mono text-sm">X-Dan-Admin-Key</code> header.
          </p>
          <ul className="mt-3 list-disc space-y-1.5 pl-5">
            <li>
              In a Claude Code cloud session: save it as the environment&apos;s network secret for <code className="font-mono text-sm break-all">{CLOUD_HOST}</code>, header <code className="font-mono text-sm">X-Dan-Admin-Key</code>.
            </li>
            <li>
              On your computer: set <code className="font-mono text-sm">DAN_ADMIN_KEY</code> to the key; the repos&apos; <code className="font-mono text-sm">.mcp.json</code> reads it.
            </li>
          </ul>
        </Section>
      </div>
    </>
  );
}

/** A new key: a button that asks for its name, then shows the key once (DAN-226: the form was over the list it adds to). */
function NewKey({ token, reload }: { token: string; reload: () => void }) {
  const [name, setName] = useState("");
  return (
    <ActionButton
      label="New key"
      icon={<PlusIcon />}
      title="New AI key"
      body={
        <>
          <p>An AI assistant with this key can do the jobs listed on this page until you revoke it. You see the key once: copy it straight into the assistant&apos;s settings, and never into a chat, a document or a repository.</p>
          <TextField label="Name" hint="Name it after where it will be used, so you know which to revoke." value={name} maxLength={60} placeholder="Claude Code, cloud sessions" onChange={(e) => setName(e.target.value)} name="key-name" autoComplete="off" data-testid="ai-key-name" />
        </>
      }
      confirm="Make the key"
      ready={Boolean(name.trim())}
      run={async () => {
        const made = await makeAiKey(token, name.trim());
        setName("");
        return {
          label: "Your new AI key",
          value: made.key,
          note: `Copy it now: it is not shown again. Give it to the assistant as the X-Dan-Admin-Key header for ${MCP_URL}.`,
        };
      }}
      onDone={reload}
      testId="make-ai-key"
    />
  );
}

function KeyRow({ aiKey, token, reload }: { aiKey: AiKey; token: string; reload: () => void }) {
  const revoked = Boolean(aiKey.revokedAt);
  return (
    <li className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-3 ${COLUMNS}`} data-testid="ai-key-row" data-key={aiKey.id}>
      <div className="min-w-0">
        <h2 className={`font-semibold wrap-anywhere ${revoked ? "text-ink-soft" : ""}`}>{aiKey.name}</h2>
        <p className="font-mono text-sm text-ink-soft">…{aiKey.hint}</p>
      </div>
      <dl className="order-last col-span-full flex flex-wrap gap-x-5 gap-y-1 lg:order-none lg:contents">
        <Cell label="Made by">{aiKey.madeBy}</Cell>
        <Cell label="Made">{when(aiKey.createdAt)}</Cell>
        <Cell label="Last used" testId="ai-key-last-used">
          {aiKey.lastUsedAt ? when(aiKey.lastUsedAt) : "Never"}
        </Cell>
      </dl>
      <div className="flex justify-end">
        {revoked ? (
          <span title={`Revoked ${when(aiKey.revokedAt)}${aiKey.revokedBy ? ` by ${aiKey.revokedBy}` : ""}`}>
            <Pill testId="ai-key-revoked">Revoked</Pill>
          </span>
        ) : (
          <ActionButton
            label="Revoke"
            danger
            title={`Revoke ${aiKey.name}?`}
            body={<p>The assistant using this key is refused from its next request. A revoked key cannot be turned back on: make a new one instead.</p>}
            confirm={`Yes, revoke ${aiKey.name}`}
            run={async () => void (await revokeAiKey(token, aiKey.id))}
            onDone={reload}
            testId="revoke-ai-key"
          />
        )}
      </div>
    </li>
  );
}
