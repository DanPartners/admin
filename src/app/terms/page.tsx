"use client";

import { useState } from "react";
import { getTerms, publishTerms, withdrawTerms } from "@/lib/api";
import { when } from "@/lib/format";
import { ActionButton } from "@/components/action";
import { PageTitle, Problem } from "@/components/ui";
import { useLoad } from "@/components/use-load";

export default function TermsPage() {
  // Wrapped, so that "no terms in force" (null) can be told from "not loaded yet".
  const { data: loaded, problem, reload, admin } = useLoad(async (token: string) => ({ terms: await getTerms(token) }));
  const data = loaded?.terms ?? null;
  const [version, setVersion] = useState("");
  const [text, setText] = useState("");
  const ready = /^\d{4}-\d{2}-\d{2}$/.test(version.trim()) && text.trim().length > 100;
  return (
    <>
      <PageTitle title="Terms" lede="Dan's terms for shops. The version in force is shown to anyone joining, who accepts it as they join, and to every owner who has not accepted it, before they carry on in the dashboard. Staff are not asked." />
      <Problem>{problem}</Problem>
      {data ? (
        <section className="mb-8" data-testid="terms-in-force">
          <h2 className="font-display text-lg font-medium">
            In force: {data.version} <span className="text-sm font-normal text-ink-soft">(published {when(data.publishedAt)})</span>
          </h2>
          <pre className="mt-2 max-h-96 overflow-y-auto border border-rule bg-paper-raised p-3 font-body text-sm whitespace-pre-wrap">{data.text}</pre>
          {data.text.includes("[") || /\bdraft\b/i.test(data.text.slice(0, 400)) ? (
            <p className="mt-2 text-sm text-accent" data-testid="terms-looks-draft">
              This version looks like a draft: it says so near the top, or still has [brackets]. Owners are being asked to accept it. Withdraw it, then publish the finished text.
            </p>
          ) : null}
          <div className="mt-3">
            <ActionButton
              label={`Withdraw ${data.version}`}
              variant="danger"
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
        </section>
      ) : loaded ? (
        <p className="mb-8 border-l-4 border-rule pl-3 text-ink-soft" data-testid="terms-none">
          No terms are in force. Nobody is asked to accept anything, and card payments cannot be switched on, until you publish a version.
        </p>
      ) : null}
      <section className="space-y-3 border border-rule bg-paper-raised p-4">
        <h2 className="font-display text-lg font-medium">Publish a new version</h2>
        <p className="text-sm text-ink-soft">Only a version reviewed by your solicitor, with every [bracket] filled in. Paste the text, or open the file.</p>
        <label className="block text-sm">
          Version (the date, e.g. 2026-11-27)
          <input className="mt-1 block w-48 border border-rule bg-paper px-2 py-1.5" value={version} onChange={(e) => setVersion(e.target.value)} data-testid="terms-version" />
        </label>
        <label className="block text-sm">
          Open a file
          <input
            className="mt-1 block text-sm"
            type="file"
            accept=".md,.txt,text/plain,text/markdown"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void file.text().then(setText);
            }}
          />
        </label>
        <textarea className="block h-64 w-full border border-rule bg-paper p-2 font-mono text-xs" value={text} onChange={(e) => setText(e.target.value)} aria-label="The terms" data-testid="terms-text" />
        {text.includes("[") ? <p className="text-sm text-accent">The text still has [brackets] to fill in.</p> : null}
        <ActionButton
          label="Publish"
          variant="danger"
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
      </section>
    </>
  );
}
