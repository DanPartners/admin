"use client";

import { useEffect, useRef, useState, type ChangeEvent, type ComponentProps } from "react";
import { listOf } from "@/lib/ai/assistant";
import { ABOUT_PROVIDER, NOTICE, PROVIDERS, providerName, type KeyProvider } from "@/lib/ai/providers";
import { problemOf } from "@/lib/answers";
import { addProviderKey, editProviderKey, replaceProviderKey, type ProviderKey } from "@/lib/api";
import { notices } from "@/lib/notices";
import { useAdmin } from "./admin-context";
import { useAskAi, useAskAiState } from "./ask-ai";
import { ModelField } from "./model-field";
import { SideSheet } from "./side-sheet";
import { SelectField, TextField } from "./ui";
import { useMediaQuery } from "./use-media-query";
import type { FormProblem } from "./use-problem-focus";

/*
 * The forms for a key that Ask AI runs on (DAN-281). A key goes to the cloud
 * once, from the field it was pasted into, and is in no other place: not in
 * the address, not in this browser's storage, and gone from the form as it closes.
 */

type FormProps = { open: boolean; onClose: () => void };

/** The cloud's own limits. It checks both again. */
const LONGEST_NAME = 60;
const LONGEST_KEY = 300;

/** The field that each of the cloud's refusals is about. */
const FIELDS: Record<string, string> = { bad_key: "secret", key_label: "label", key_model: "model" };

/** Sends one of these forms, and says so in the frame when it was closed meanwhile. */
function useSending({ open, onClose, failed }: FormProps & { failed: string }) {
  const { act } = useAdmin();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<FormProblem | null>(null);
  const isOpen = useRef(open);
  useEffect(() => {
    isOpen.current = open;
  }, [open]);

  async function send<T>(run: (token: string) => Promise<T>, done: (made: T) => void) {
    setBusy(true);
    setProblem(null);
    try {
      const made = await act(run);
      if (isOpen.current) onClose();
      done(made);
    } catch (error) {
      const { problem: text, code } = problemOf(error);
      if (isOpen.current) setProblem({ text, field: FIELDS[code] ?? null });
      else notices.say(`${failed} ${text}`, { tone: "bad" });
    } finally {
      setBusy(false);
    }
  }

  return { busy, problem, setProblem, send, wrongIn: (field: string) => (problem?.field === field ? problem.text : null) };
}

/** Where a key is pasted. A browser and a password manager are asked to leave it alone: it is not Dan's password. */
function SecretField({ provider, ...props }: { provider: KeyProvider } & Omit<ComponentProps<typeof TextField>, "label" | "hint">) {
  return (
    <TextField
      {...props}
      label="Key"
      name="secret"
      type="password"
      mono
      maxLength={LONGEST_KEY}
      autoComplete="off"
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      data-1p-ignore
      data-lpignore="true"
      hint={
        <>
          Make one for Dan alone at{" "}
          <a href={ABOUT_PROVIDER[provider].keysAt} target="_blank" rel="noopener noreferrer" className="inline-link">
            {providerName(provider)}
          </a>
          . You cannot see it here again.
        </>
      }
    />
  );
}

export function AddKey({ onAdded, ...form }: FormProps & { onAdded: (key: ProviderKey) => void }) {
  const [provider, setProvider] = useState<KeyProvider>(PROVIDERS[0]);
  const [label, setLabel] = useState("");
  const [secret, setSecret] = useState("");
  const { busy, problem, setProblem, send, wrongIn } = useSending({ ...form, failed: "The key was not added." });
  // A finger does not get the keyboard at once: it would cover half of the form.
  const byFinger = useMediaQuery("(any-pointer: coarse)");
  const { also } = ABOUT_PROVIDER[provider];

  function submit() {
    if (!label.trim()) return setProblem({ field: "label", text: "Give it a name." });
    if (!secret.trim()) return setProblem({ field: "secret", text: "Paste the key." });
    void send(
      (token) => addProviderKey(token, { provider, label: label.trim(), secret: secret.trim() }),
      (key) => {
        setSecret("");
        onAdded(key);
      },
    );
  }

  return (
    <SideSheet
      open={form.open}
      title="Add a key for Ask AI"
      isDirty={label !== "" || secret !== ""}
      busy={busy}
      action="Add this key"
      doing="Adding it…"
      problem={problem}
      onSubmit={submit}
      onClose={() => {
        setSecret("");
        form.onClose();
      }}
      testId="new-provider-key"
    >
      <SelectField
        label="Provider"
        name="provider"
        value={provider}
        onChange={({ target }) => {
          const picked = PROVIDERS.find((one) => one === target.value);
          if (picked && !busy) setProvider(picked);
        }}
        data-testid="provider-key-provider"
      >
        {PROVIDERS.map((one) => (
          <option key={one} value={one}>
            {providerName(one)}
          </option>
        ))}
      </SelectField>
      <TextField
        label="Name"
        name="label"
        hint="So that every admin knows which one it is. The key itself is not shown again."
        value={label}
        readOnly={busy}
        maxLength={LONGEST_NAME}
        autoComplete="off"
        problem={wrongIn("label")}
        onChange={typed(setLabel, setProblem)}
        data-autofocus={!byFinger || undefined}
        data-testid="provider-key-label"
      />
      <SecretField provider={provider} value={secret} readOnly={busy} problem={wrongIn("secret")} onChange={typed(setSecret, setProblem)} data-testid="provider-key-secret" />
      <p className="notice">
        {NOTICE} {also}
      </p>
    </SideSheet>
  );
}

/** What is typed goes into its field, and what was said to be wrong with the form is no longer said. */
function typed(set: (value: string) => void, setProblem: (problem: null) => void) {
  return ({ target }: ChangeEvent<HTMLInputElement>) => {
    set(target.value);
    setProblem(null);
  };
}

/** The default model of one key, from what its provider says that it can use. */
function useDefaultModel(key: ProviderKey) {
  const { readModels } = useAskAi();
  const list = useAskAiState((state) => state.models[listOf(key)]);
  const [model, setModel] = useState(key.defaultModel ?? "");
  useEffect(() => {
    void readModels(key);
  }, [key, readModels]);
  return { model, setModel, list, onAgain: () => void readModels(key) };
}

/** The second step of adding a key. */
export function NewKeysModel({ providerKey, ...form }: FormProps & { providerKey: ProviderKey }) {
  const { model, setModel, list, onAgain } = useDefaultModel(providerKey);
  const { busy, problem, setProblem, send, wrongIn } = useSending({ ...form, failed: "The model was not saved." });
  return (
    <SideSheet
      {...form}
      title="The key is added"
      isDirty={false}
      busy={busy}
      action="Save"
      doing="Saving…"
      cancel="Not now"
      problem={problem}
      onSubmit={() => {
        if (!model) return setProblem({ field: "model", text: "Pick one, or press Not now." });
        void send(
          (token) => editProviderKey(token, providerKey.id, providerKey.label, model),
          () => notices.say(`${providerKey.label} starts with ${model}.`),
        );
      }}
      testId="new-key-model"
    >
      <p className="type-hint text-ink-soft">
        Which model shall a chat with <strong>{providerKey.label}</strong> start with? In a chat you can still pick another.
      </p>
      <ModelField
        label="Model"
        list={list}
        value={model}
        none="Pick a model"
        readOnly={busy}
        problem={wrongIn("model")}
        onPick={(next) => {
          setModel(next);
          setProblem(null);
        }}
        onAgain={onAgain}
      />
    </SideSheet>
  );
}

export function EditKey({ providerKey, ...form }: FormProps & { providerKey: ProviderKey }) {
  const [label, setLabel] = useState(providerKey.label);
  const { model, setModel, list, onAgain } = useDefaultModel(providerKey);
  const { busy, problem, setProblem, send, wrongIn } = useSending({ ...form, failed: `${providerKey.label} was not changed.` });

  function submit() {
    if (!label.trim()) return setProblem({ field: "label", text: "Give it a name." });
    void send(
      (token) => editProviderKey(token, providerKey.id, label.trim(), model || null),
      () => notices.say(`${label.trim()} is saved.`),
    );
  }

  return (
    <SideSheet
      {...form}
      title={`Edit ${providerKey.label}`}
      isDirty={label !== providerKey.label || model !== (providerKey.defaultModel ?? "")}
      busy={busy}
      action="Save"
      doing="Saving…"
      problem={problem}
      onSubmit={submit}
      testId="edit-key"
    >
      <p className="type-hint text-ink-soft">
        {providerName(providerKey.provider)}, <span className="font-mono">…{providerKey.last4}</span>
      </p>
      <TextField
        label="Name"
        name="label"
        value={label}
        readOnly={busy}
        maxLength={LONGEST_NAME}
        autoComplete="off"
        problem={wrongIn("label")}
        onChange={typed(setLabel, setProblem)}
        data-testid="provider-key-label"
      />
      <ModelField
        label="Default model"
        list={list}
        value={model}
        none="None: pick one in each chat"
        readOnly={busy}
        problem={wrongIn("model")}
        onPick={(next) => {
          setModel(next);
          setProblem(null);
        }}
        onAgain={onAgain}
      />
    </SideSheet>
  );
}

export function ReplaceKey({ providerKey, ...form }: FormProps & { providerKey: ProviderKey }) {
  const { label, last4, provider, id } = providerKey;
  const [secret, setSecret] = useState("");
  const { busy, problem, setProblem, send, wrongIn } = useSending({ ...form, failed: `The key of ${label} was not replaced.` });

  function submit() {
    if (!secret.trim()) return setProblem({ field: "secret", text: "Paste the new key." });
    void send(
      (token) => replaceProviderKey(token, id, secret.trim()),
      (key) => {
        setSecret("");
        notices.say(`${label} now has the key that ends in ${key.last4}.`);
      },
    );
  }

  return (
    <SideSheet
      open={form.open}
      title={`A new key for ${label}`}
      isDirty={secret !== ""}
      busy={busy}
      action="Replace the key"
      doing="Replacing it…"
      problem={problem}
      onSubmit={submit}
      onClose={() => {
        setSecret("");
        form.onClose();
      }}
      testId="replace-key"
    >
      <p className="type-hint text-ink-soft">
        It takes the place of <span className="font-mono">…{last4}</span> at once, for every admin. The name and the default model stay. {providerName(provider)} still takes the old one until you delete it there.
      </p>
      <SecretField provider={provider} value={secret} readOnly={busy} problem={wrongIn("secret")} onChange={typed(setSecret, setProblem)} data-testid="provider-key-secret" />
    </SideSheet>
  );
}
