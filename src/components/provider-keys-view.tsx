"use client";

import { Pencil, RefreshCw, Star, Trash2 } from "lucide-react";
import Link from "next/link";
import { Fragment, useRef, useState } from "react";
import { logPath } from "@/lib/activity";
import { NOTICE, providerName } from "@/lib/ai/providers";
import type { ProviderKey } from "@/lib/api";
import { ago, shortDay } from "@/lib/format";
import { PROVIDER_KEYS } from "@/lib/questions";
import { useAdmin } from "./admin-context";
import { deleteProviderKey, startWithKey } from "./asks";
import { Bones, Card } from "./card";
import { Head } from "./head";
import { LoadError } from "./load-error";
import { MoreMenu } from "./more-menu";
import { AddKey, EditKey, NewKeysModel, ReplaceKey } from "./provider-key-forms";
import { ReadAt } from "./read-at";
import { Button, Pill } from "./ui";
import { useAnswer } from "./use-answer";
import { useFocusAfter } from "./use-focus-after";
import { useKeyTabs } from "./use-key-tabs";
import { useNow } from "./use-now";

/** As many as the cloud keeps (`MAX_KEYS` in its src/provider_keys.rs), which refuses one more. */
const MOST = 20;

/** Which form is open, and for which key. `added`: the key that is there by now, for the second step of adding one. */
type Form = { kind: "add"; added: ProviderKey | null } | { kind: "edit" | "replace"; key: ProviderKey };
/** Each time a form opens it is a new one, so it starts from what is so at that moment. */
type Forms = { form: Form | null; isOpen: boolean; times: number };

/**
 * Dan's own keys at AI providers, which Ask AI runs on (DAN-281). Every admin
 * has the same list. The cloud keeps each key sealed, and only its last four
 * characters ever come back to a browser.
 */
export function ProviderKeysView() {
  const tabs = useKeyTabs();
  const [{ form, isOpen, times }, setForms] = useState<Forms>({ form: null, isOpen: false, times: 0 });
  const open = (next: Form) => setForms((now) => ({ form: next, isOpen: true, times: now.times + 1 }));
  const close = () => setForms((now) => ({ ...now, isOpen: false }));
  const add = () => open({ kind: "add", added: null });

  return (
    <div className="stack">
      <Head
        title="AI keys"
        tabs={tabs}
        actions={
          <Button variant="accent" className="not-on-phone" onClick={add} data-testid="add-provider-key">
            Add a key
          </Button>
        }
      >
        <p>Our own keys at AI providers. Ask AI runs on them, and every admin uses the same ones.</p>
      </Head>
      <Button variant="accent" className="on-phone w-full" onClick={add}>
        Add a key
      </Button>
      <div className="record is-keys">
        <div>
          <Keys onOpen={open} />
        </div>
        <div className="record-beside">
          <WhatTheyAreFor />
        </div>
      </div>
      {form?.kind === "add" ? (
        <Fragment key={times}>
          <AddKey open={isOpen && !form.added} onClose={close} onAdded={(added) => setForms((now) => ({ ...now, form: { kind: "add", added }, isOpen: true }))} />
          {/* Only now can the provider say which models the key can use. It takes the place of the form before it, so it stands after it. */}
          {form.added ? <NewKeysModel open={isOpen} onClose={close} providerKey={form.added} /> : null}
        </Fragment>
      ) : null}
      {form?.kind === "edit" ? <EditKey key={times} open={isOpen} onClose={close} providerKey={form.key} /> : null}
      {form?.kind === "replace" ? <ReplaceKey key={times} open={isOpen} onClose={close} providerKey={form.key} /> : null}
    </div>
  );
}

function Keys({ onOpen }: { onOpen: (form: Form) => void }) {
  const keys = useAnswer(PROVIDER_KEYS);
  const count = keys.data?.length ?? 0;
  return (
    <Card testId="provider-keys">
      {keys.problem ? (
        <LoadError busy={keys.busy} onRetry={keys.reload}>
          The keys could not be read{keys.data ? " again" : ""}. {keys.problem}
        </LoadError>
      ) : null}
      {!keys.data ? (
        keys.problem ? null : (
          <Bones rows={4} />
        )
      ) : count === 0 ? (
        <p className="card-none" data-testid="no-provider-keys">
          There is no key yet, so Ask AI cannot answer.
        </p>
      ) : (
        <>
          <ul className="key-list" data-testid="provider-key-list">
            {keys.data.map((key) => (
              <Row key={key.id} providerKey={key} onOpen={onOpen} />
            ))}
          </ul>
          <p className="card-note">
            {count} of {MOST} keys.{count < MOST ? "" : " That is the most: delete one before you add another."}
          </p>
        </>
      )}
      <ReadAt at={keys.readAt} busy={keys.busy} onAgain={keys.reload} what="the keys" />
    </Card>
  );
}

function Row({ providerKey: key, onOpen }: { providerKey: ProviderKey; onOpen: (form: Form) => void }) {
  const { actions } = useAdmin();
  const now = useNow();
  const row = useRef<HTMLLIElement>(null);
  useFocusAfter(row, "li");
  return (
    <li ref={row} data-testid="provider-key-row" data-key={key.id}>
      <div className="key-name">
        <p>
          <strong>{key.label}</strong> <span className="font-mono">…{key.last4}</span> {key.isDefault ? <Pill tone="ok">Default</Pill> : null}
        </p>
        <p>
          {providerName(key.provider)} · {key.defaultModel ? <span className="font-mono">{key.defaultModel}</span> : "No default model"}
        </p>
        <p>
          Added {shortDay(key.addedAt)} by {key.addedBy}
          {key.replacedAt ? `. Replaced ${shortDay(key.replacedAt)}${key.replacedBy ? ` by ${key.replacedBy}` : ""}` : ""}
        </p>
      </div>
      <p className="key-used" data-testid="provider-key-last-used">
        {key.lastUsedAt ? `Last used ${ago(key.lastUsedAt, now)}` : "Never used"}
      </p>
      <MoreMenu
        className="key-more"
        label={`More for ${key.label}`}
        testId="provider-key-more"
        actions={[
          { label: "Edit the name and model", icon: Pencil, onChoose: () => onOpen({ kind: "edit", key }), testId: "edit-provider-key" },
          { label: "Replace the key", icon: RefreshCw, onChoose: () => onOpen({ kind: "replace", key }), testId: "replace-provider-key" },
          ...(key.isDefault ? [] : [{ label: "Make it the default", icon: Star, onChoose: () => actions.ask(startWithKey(key)), testId: "default-provider-key" }]),
          { label: "Delete", icon: Trash2, apart: true, danger: true, onChoose: () => actions.ask(deleteProviderKey(key)), testId: "delete-provider-key" },
        ]}
      />
    </li>
  );
}

function WhatTheyAreFor() {
  return (
    <Card title="What becomes of them" testId="provider-key-notice">
      <div className="card-body">
        <p>{NOTICE}</p>
        <p>
          Dan&apos;s cloud keeps each key sealed. It opens one for this app&apos;s own server, for one request at a time, and no browser ever sees it again: a key that is lost is made anew at its provider.
        </p>
        <p>The provider bills us for what Ask AI uses. Set a monthly limit there.</p>
        <p>
          Who added, changed or deleted a key is in{" "}
          <Link href={logPath({ what: "keys" })} prefetch={false} className="inline-link">
            Activity
          </Link>
          .
        </p>
      </div>
    </Card>
  );
}
