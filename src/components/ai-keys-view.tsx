"use client";

import { Ban, Check } from "lucide-react";
import Link from "next/link";
import { useRef } from "react";
import { logPath } from "@/lib/activity";
import { API_URL, MCP_URL, type AiKey } from "@/lib/api";
import { ago, counted, shortDay, when } from "@/lib/format";
import { AI_KEYS } from "@/lib/questions";
import { useAdmin } from "./admin-context";
import { newAiKey, revokeKey } from "./asks";
import { Breaks } from "./breaks";
import { Bones, Card } from "./card";
import { Head } from "./head";
import { LoadError } from "./load-error";
import { ReadAt } from "./read-at";
import { WithCopy } from "./shop-about";
import { Button, Folded } from "./ui";
import { useAnswer } from "./use-answer";
import { useFocusAfter } from "./use-focus-after";
import { useKeyTabs } from "./use-key-tabs";
import { useNow } from "./use-now";

/** How many can work at once: the cloud's own number (its `MAX_AI_KEYS`), which refuses one more. */
const MOST = 20;

const HEADER = "X-Dan-Admin-Key";

/** The cloud's host name, for the network secret of a cloud session. */
const CLOUD_HOST = URL.canParse(API_URL) ? new URL(API_URL).host : API_URL;

/**
 * Keys that let an AI assistant use Dan's admin MCP (DAN-116). What a key may
 * do is the cloud's to say (its src/mcp.rs): this page makes, lists and revokes
 * them, and says it in words.
 */
export function AiKeysView() {
  const { actions } = useAdmin();
  const make = () => actions.ask(newAiKey());
  const tabs = useKeyTabs();
  return (
    <div className="stack">
      <Head
        title="AI keys"
        tabs={tabs}
        actions={
          <Button variant="accent" className="not-on-phone" onClick={make} data-testid="make-ai-key">
            Make a key
          </Button>
        }
      >
        <p>Keys we give out. Each lets an AI assistant outside this app, such as Claude Code, do a few of its jobs for you.</p>
      </Head>
      <Button variant="accent" className="on-phone w-full" onClick={make}>
        Make a key
      </Button>
      <div className="record is-keys">
        <div>
          <Keys />
        </div>
        <div className="record-beside">
          <WhatItCan />
          <HowItIsUsed />
        </div>
      </div>
    </div>
  );
}

function Keys() {
  const keys = useAnswer(AI_KEYS);
  const working = keys.data?.filter((key) => !key.revokedAt) ?? [];
  const revoked = keys.data?.filter((key) => key.revokedAt) ?? [];
  return (
    <Card testId="ai-keys">
      {keys.problem ? (
        <LoadError busy={keys.busy} onRetry={keys.reload}>
          The keys could not be read{keys.data ? " again" : ""}. {keys.problem}
        </LoadError>
      ) : null}
      {!keys.data ? (
        keys.problem ? null : (
          <Bones rows={4} />
        )
      ) : working.length === 0 ? (
        <p className="card-none" data-testid="no-ai-keys">
          {revoked.length === 0 ? "There is no AI key yet" : "No AI key works now"}, so no assistant outside this app can use it.
        </p>
      ) : (
        <>
          <ul className="key-list" data-testid="ai-key-list">
            {working.map((key) => (
              <WorkingKey key={key.id} aiKey={key} />
            ))}
          </ul>
          <p className="card-note">
            {working.length} of {MOST} keys working.{working.length < MOST ? "" : " That is the most: revoke one before you make another."}
          </p>
        </>
      )}
      {revoked.length > 0 ? (
        <div className="card-fold">
          <Folded summary={counted(revoked.length, "revoked key")} testId="ai-keys-revoked">
            <ul className="key-list">
              {revoked.map((key) => (
                <li key={key.id} data-testid="ai-key-row" data-key={key.id}>
                  <KeyName aiKey={key} />
                  <div className="key-used">
                    <p data-testid="ai-key-revoked">
                      Revoked {when(key.revokedAt)}
                      {key.revokedBy ? ` by ${key.revokedBy}` : ""}
                    </p>
                    {/* Still worth knowing to the minute: somebody else may have had it. */}
                    <p>{key.lastUsedAt ? `Last used ${when(key.lastUsedAt)}` : "Never used"}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Folded>
        </div>
      ) : null}
      <ReadAt at={keys.readAt} busy={keys.busy} onAgain={keys.reload} what="the keys" />
    </Card>
  );
}

function WorkingKey({ aiKey }: { aiKey: AiKey }) {
  const { actions } = useAdmin();
  const now = useNow();
  const row = useRef<HTMLLIElement>(null);
  // A key that was revoked goes under the fold, and the focus with it.
  useFocusAfter(row, "li");
  return (
    <li ref={row} data-testid="ai-key-row" data-key={aiKey.id}>
      <KeyName aiKey={aiKey} />
      <p className="key-used" data-testid="ai-key-last-used">
        {aiKey.lastUsedAt ? `Last used ${ago(aiKey.lastUsedAt, now)}` : "Never used"}
      </p>
      <button type="button" className="key-revoke link-button" onClick={() => actions.ask(revokeKey(aiKey))} data-testid="revoke-ai-key">
        Revoke<span className="sr-only"> {aiKey.name}</span>
      </button>
    </li>
  );
}

function KeyName({ aiKey: { name, hint, madeBy, createdAt } }: { aiKey: AiKey }) {
  return (
    <div className="key-name">
      <p>
        <strong>{name}</strong> <span className="font-mono">…{hint}</span>
      </p>
      <p>
        Made {shortDay(createdAt)} by {madeBy}
      </p>
    </div>
  );
}

/** What a key opens and what it does not: the cloud's list of tools, in words. */
function WhatItCan() {
  return (
    <Card title="What a key can do" testId="ai-key-powers">
      <p className="card-say">
        It works until you revoke it. What an assistant changes is in{" "}
        <Link href={logPath({ who: "key" })} prefetch={false} className="inline-link">
          Activity
        </Link>{" "}
        under the key&apos;s name.
      </p>
      <ul className="ticks">
        <Can>Read how many real shops there are, how many are open and how many people are waiting to join.</Can>
        <Can>Read each shop (name, address, status, plan, owner&apos;s email, domains, card payments and orders today) and its latest orders, never a customer&apos;s details.</Can>
        <Can>List, make and remove demo shops, switch a demo&apos;s own address on or off, and make the built-in demos again.</Can>
        <Can>Make test shops and remove them, never a real shop. The owner of a new one is emailed a link to choose a password, which the assistant does not see.</Can>
        <Can testId="ai-key-drafts">
          Save a menu it has read as a draft in a shop, and translations of a Dan Pro shop&apos;s menu names. Customers see none of it: the owner checks a draft and publishes it in their dashboard.
        </Can>
        <li className="is-not">
          <Ban size={16} aria-hidden />
          <span>It cannot touch deals, plans, suspending, Stripe or Uber resets, terms, invites, support sessions, the waiting list, the activity log or AI keys.</span>
        </li>
      </ul>
    </Card>
  );
}

function Can({ testId, children }: { testId?: string; children: React.ReactNode }) {
  return (
    <li data-testid={testId}>
      <Check size={16} aria-hidden />
      <span>{children}</span>
    </li>
  );
}

function HowItIsUsed() {
  return (
    <Card>
      <div className="key-use">
        <Folded summary="How an assistant uses it" testId="ai-key-use">
          <dl className="lines">
            <div>
              <dt>Address</dt>
              <dd>
                <WithCopy value={MCP_URL} what="the address">
                  <span className="font-mono" data-testid="mcp-url">
                    <Breaks text={MCP_URL} />
                  </span>
                </WithCopy>
              </dd>
            </div>
            <div>
              <dt>Header</dt>
              <dd>
                <WithCopy value={HEADER} what="the name of the header">
                  <span className="font-mono">{HEADER}</span>
                </WithCopy>
              </dd>
            </div>
          </dl>
          <div className="key-how">
            <p>
              <strong>In a Claude Code cloud session:</strong> save the key as the environment&apos;s network secret for{" "}
              <span className="font-mono">
                <Breaks text={CLOUD_HOST} />
              </span>
              , header <span className="font-mono">{HEADER}</span>.
            </p>
            <p>
              <strong>On your computer:</strong> set <span className="font-mono">DAN_ADMIN_KEY</span> to the key. The repositories&apos; <span className="font-mono">.mcp.json</span> reads it.
            </p>
            <p>Never put a key into a chat, a document or a repository.</p>
          </div>
        </Folded>
      </div>
    </Card>
  );
}
