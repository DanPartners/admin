"use client";

import { useState } from "react";
import { API_URL, MCP_URL, getAiKeys, makeAiKey, revokeAiKey, type AiKey } from "@/lib/api";
import { when } from "@/lib/format";
import { ActionButton } from "@/components/action";
import { PageTitle, Pill, Problem } from "@/components/ui";
import { useLoad } from "@/components/use-load";

/** The cloud's host name, for the network secret in a cloud session. */
const CLOUD_HOST = (() => {
  try {
    return new URL(API_URL).host;
  } catch {
    return API_URL;
  }
})();

/**
 * AI keys (DAN-116): keys that let an AI assistant use Dan's admin MCP. The
 * cloud decides what a key may do; this page makes, lists and revokes them.
 */
export default function AiKeysPage() {
  const { data, problem, reload, admin } = useLoad(getAiKeys);
  const [name, setName] = useState("");
  const working = data?.filter((key) => !key.revokedAt).length ?? 0;
  return (
    <>
      <PageTitle
        title="AI keys"
        lede="A key lets an AI assistant, such as Claude Code, do a few of these jobs for you through Dan's admin MCP. It works until you revoke it. What an assistant changes is in the activity log under the key's name."
      />
      <Problem>{problem}</Problem>

      <section className="mb-6 grid gap-4 border border-rule bg-paper-raised p-4 sm:grid-cols-2" data-testid="ai-key-powers">
        <div>
          <h2 className="mb-1 font-display text-lg font-medium">What a key can do</h2>
          <ul className="list-disc pl-5 text-sm leading-relaxed">
            <li>List, make and remove demo shops, switch a demo&apos;s own address on or off, and make the built-in demos again.</li>
            <li>Read the overview counts, the shops (name, address, status, plan, owner email, domains, card payments, orders today) and a shop&apos;s recent orders, never a customer&apos;s details.</li>
            <li data-testid="ai-key-drafts">
              Save a menu it has read as a draft in a shop, and save translations of a Dan Pro shop&apos;s menu names as drafts. A draft changes nothing customers see: the owner checks it and publishes it in their dashboard.
            </li>
          </ul>
          <p className="mt-2 text-sm text-ink-soft">
            Nothing else: no deals, plans, suspending, Stripe or Uber resets, terms, invites, support sessions, the waiting list, the activity log or AI keys.
          </p>
        </div>
        <div>
          <h2 className="mb-1 font-display text-lg font-medium">How an assistant uses it</h2>
          <p className="text-sm leading-relaxed">
            The MCP address is <code className="font-mono text-xs break-all" data-testid="mcp-url">{MCP_URL}</code>, with the key in the <code className="font-mono text-xs">X-Dan-Admin-Key</code> header.
          </p>
          <ul className="mt-1 list-disc pl-5 text-sm leading-relaxed">
            <li>
              In a Claude Code cloud session: save it as the environment&apos;s network secret for <code className="font-mono text-xs">{CLOUD_HOST}</code>, header <code className="font-mono text-xs">X-Dan-Admin-Key</code>.
            </li>
            <li>
              On your computer: set <code className="font-mono text-xs">DAN_ADMIN_KEY</code> to the key; the repos&apos; <code className="font-mono text-xs">.mcp.json</code> reads it.
            </li>
          </ul>
        </div>
      </section>

      {data ? (
        <>
          <section className="mb-6 border border-rule bg-paper-raised p-4" data-testid="new-ai-key">
            <h2 className="mb-1 font-display text-lg font-medium">New key</h2>
            <p className="mb-3 text-sm text-ink-soft">Name it after where it will be used, so you know which to revoke. The key is shown once.</p>
            <div className="flex flex-wrap items-end gap-3">
              <label className="min-w-0 flex-1 text-sm sm:max-w-sm">
                Name
                <input
                  className="mt-1 block w-full border border-rule bg-paper px-2 py-1.5"
                  value={name}
                  maxLength={60}
                  placeholder="Claude Code, cloud sessions"
                  onChange={(e) => setName(e.target.value)}
                  name="key-name"
                  data-testid="ai-key-name"
                  autoComplete="off"
                />
              </label>
              <ActionButton
                label="Make a key"
                variant="ink"
                disabled={!name.trim()}
                title={`Make the key ${name.trim()}?`}
                body={
                  <p>
                    An AI assistant with this key can do the jobs listed above until you revoke it. You see the key once: copy it straight into the assistant&apos;s settings, and never into a chat, a document or a repository.
                  </p>
                }
                confirm="Make it"
                run={async () => {
                  const made = await makeAiKey(admin.token, name.trim());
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
            </div>
          </section>

          {/* relative: the table's hidden "Actions" heading stays inside the scrolling box on a phone. */}
          <div className="relative overflow-x-auto border border-rule">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <thead className="bg-paper-deep text-xs tracking-wide text-ink-soft uppercase">
                <tr>
                  <th className="p-2">Key</th>
                  <th className="p-2">Made by</th>
                  <th className="p-2">Made</th>
                  <th className="p-2">Last used</th>
                  <th className="p-2">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {data.map((key) => (
                  <KeyRow key={key.id} aiKey={key} token={admin.token} reload={reload} />
                ))}
              </tbody>
            </table>
            {data.length === 0 ? <p className="p-4 text-ink-soft">No AI keys yet.</p> : null}
          </div>
          <p className="mt-2 text-xs text-ink-soft">{working} of 20 keys working.</p>
        </>
      ) : problem ? null : (
        <p className="text-ink-soft">Loading…</p>
      )}
    </>
  );
}

function KeyRow({ aiKey, token, reload }: { aiKey: AiKey; token: string; reload: () => void }) {
  const revoked = Boolean(aiKey.revokedAt);
  return (
    <tr className={`bg-paper-raised ${revoked ? "text-ink-soft" : "hover:bg-paper"}`} data-testid="ai-key-row" data-key={aiKey.id}>
      <td className="p-2">
        <span className="font-display font-medium">{aiKey.name}</span>
        <span className="block font-mono text-xs text-ink-soft">…{aiKey.hint}</span>
      </td>
      <td className="p-2 text-xs break-all">{aiKey.madeBy}</td>
      <td className="p-2 text-xs">{when(aiKey.createdAt)}</td>
      <td className="p-2 text-xs" data-testid="ai-key-last-used">
        {aiKey.lastUsedAt ? when(aiKey.lastUsedAt) : "Never"}
      </td>
      <td className="p-2">
        <div className="flex justify-end">
          {revoked ? (
            <span title={`Revoked ${when(aiKey.revokedAt)}${aiKey.revokedBy ? ` by ${aiKey.revokedBy}` : ""}`}>
              <Pill tone="quiet" testId="ai-key-revoked">
                revoked
              </Pill>
            </span>
          ) : (
            <ActionButton
              label="Revoke"
              variant="danger"
              title={`Revoke ${aiKey.name}?`}
              body={<p>The assistant using this key is refused from its next request. A revoked key cannot be turned back on: make a new one instead.</p>}
              confirm={`Yes, revoke ${aiKey.name}`}
              run={async () => void (await revokeAiKey(token, aiKey.id))}
              onDone={reload}
              testId="revoke-ai-key"
            />
          )}
        </div>
      </td>
    </tr>
  );
}
