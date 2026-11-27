"use client";

import { useState } from "react";
import { getTerms, publishTerms } from "@/lib/api";
import { when } from "@/lib/format";
import { ActionButton } from "@/components/action";
import { PageTitle, Problem } from "@/components/ui";
import { useLoad } from "@/components/use-load";

export default function TermsPage() {
  const { data, problem, reload, admin } = useLoad(getTerms);
  const [version, setVersion] = useState("");
  const [text, setText] = useState("");
  const ready = /^\d{4}-\d{2}-\d{2}$/.test(version.trim()) && text.trim().length > 100;
  return (
    <>
      <PageTitle title="Terms" lede="Dan's terms for shops. A new version is shown to every owner, who must accept it; until then the version they accepted applies." />
      <Problem>{problem}</Problem>
      {data ? (
        <section className="mb-8" data-testid="terms-in-force">
          <h2 className="font-display text-lg font-medium">
            In force: {data.version} <span className="text-sm font-normal text-ink-soft">(published {when(data.publishedAt)})</span>
          </h2>
          <pre className="mt-2 max-h-96 overflow-y-auto border border-rule bg-paper-raised p-3 font-body text-sm whitespace-pre-wrap">{data.text}</pre>
        </section>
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
          body={<p>Every owner is asked to accept them under Settings, Subscription. It cannot be taken back: a correction is a newer version.</p>}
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
