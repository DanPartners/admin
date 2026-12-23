"use client";

import { useState } from "react";
import { getTerms, publishTerms, withdrawTerms } from "@/lib/api";
import { when } from "@/lib/format";
import { ActionButton } from "./action";
import { Empty, Loading, PageTitle, Problem, Section, TextArea, TextField } from "./ui";
import { useLoad } from "./use-load";

export function TermsView() {
  // Wrapped, so that "no terms in force" (null) can be told from "not loaded yet".
  const { data: loaded, problem, reload, admin } = useLoad(async (token: string) => ({ terms: await getTerms(token) }));
  const data = loaded?.terms ?? null;
  const [version, setVersion] = useState("");
  const [text, setText] = useState("");
  const ready = /^\d{4}-\d{2}-\d{2}$/.test(version.trim()) && text.trim().length > 100;
  return (
    <>
      <PageTitle title="Terms" lede="Dan's terms for shops. The version in force is shown to anyone joining, who accepts it as they join, and to every owner who has not accepted it, before they carry on in the dashboard." />
      <Problem>{problem}</Problem>
      <div className="space-y-section">
        {data ? (
          <Section title={`In force: ${data.version}`} action={<span className="type-hint text-ink-soft">Published {when(data.publishedAt)}</span>} testId="terms-in-force">
            {data.text.includes("[") || /\bdraft\b/i.test(data.text.slice(0, 400)) ? (
              <p className="mb-4 notice-bad" data-testid="terms-looks-draft">
                This version looks like a draft: it says so near the top, or still has [brackets]. Owners are being asked to accept it. Withdraw it, then publish the finished text.
              </p>
            ) : null}
            {/* It scrolls, so the keyboard can reach it. */}
            <pre className="tile max-h-96 overflow-y-auto p-4 font-body wrap-anywhere whitespace-pre-wrap" tabIndex={0} aria-label={`The terms, version ${data.version}`}>
              {data.text}
            </pre>
            <div className="mt-4">
              <ActionButton
                label={`Withdraw ${data.version}`}
                danger
                title={`Withdraw terms ${data.version}?`}
                body={
                  <p>
                    Owners stop being asked to accept this version. The latest earlier version, if there is one, is in force again; with none left, nobody is asked anything until you publish. What owners already accepted stays on record.
                  </p>
                }
                confirm={`Yes, withdraw ${data.version}`}
                run={async () => {
                  await withdrawTerms(admin.token, data.version);
                }}
                onDone={reload}
                testId="withdraw-terms"
              />
            </div>
          </Section>
        ) : loaded ? (
          <Empty testId="terms-none">No terms are in force. Nobody is asked to accept anything, and card payments cannot be switched on, until you publish a version.</Empty>
        ) : problem ? null : (
          <Loading />
        )}
        <Section title="Publish a new version">
          <p className="text-ink-soft">Only a version reviewed by your solicitor, with every [bracket] filled in. Paste the text, or open the file.</p>
          <div className="mt-4 space-y-stack">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Version" hint="The date, such as 2026-11-30." value={version} onChange={(e) => setVersion(e.target.value)} autoComplete="off" data-testid="terms-version" />
              <TextField
                label="Open a file"
                type="file"
                accept=".md,.txt,text/plain,text/markdown"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void file.text().then(setText);
                }}
              />
            </div>
            <TextArea label="The terms" mono rows={12} value={text} onChange={(e) => setText(e.target.value)} data-testid="terms-text" />
            {text.includes("[") ? <p className="notice-warn">The text still has [brackets] to fill in.</p> : null}
            <ActionButton
              label="Publish"
              variant="ink"
              disabled={!ready}
              title={`Publish terms ${version}?`}
              body={<p>Anyone joining accepts them as they join, and every owner who has not accepted them is stopped in the dashboard until they do. You can withdraw a version published by mistake.</p>}
              confirm={`Yes, publish ${version}`}
              run={async () => {
                await publishTerms(admin.token, version.trim(), text);
                setVersion("");
                setText("");
              }}
              onDone={reload}
              testId="publish-terms"
            />
          </div>
        </Section>
      </div>
    </>
  );
}
