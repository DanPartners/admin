"use client";

import { useEffect, useRef, useState } from "react";
import { ACTIVITY, SHOPS, TERMS } from "@/lib/questions";
import { askedWords, draftWords, freeVersion, TERMS_BYTES, textOfFile, textProblem, usedVersions, versionProblem } from "@/lib/terms";
import { useAdmin } from "./admin-context";
import { publishTheTerms } from "./asks";
import { LoadError } from "./load-error";
import { SideSheet } from "./side-sheet";
import { Button, TextArea, TextField } from "./ui";
import { useAnswer } from "./use-answer";
import { useMediaQuery } from "./use-media-query";
import { useNow } from "./use-now";
import type { FormProblem } from "./use-problem-focus";

/**
 * A new version of the terms: its name and its text, from a file or typed. It
 * leads to a question, as every owner then has to accept it. What was typed
 * stays until it is published. The page makes a new one each time it opens.
 */
export function PublishTerms({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { actions } = useAdmin();
  const activity = useAnswer(ACTIVITY);
  const shops = useAnswer(SHOPS);
  const terms = useAnswer(TERMS);
  const now = useNow();
  const [named, setNamed] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<FormProblem | null>(null);
  // A finger does not get the keyboard at once: it would cover half of the form.
  const byFinger = useMediaQuery("(any-pointer: coarse)");
  const isOpen = useRef(open);
  useEffect(() => {
    isOpen.current = open;
  }, [open]);

  // An owner said yes to a name. So a name that was ever used is not free, also when its version was withdrawn.
  const used = usedVersions({ activity: activity.data, shops: shops.data, inForce: terms.data });
  const known = [activity, shops, terms];
  const unread = known.filter((one) => one.problem);
  const version = (named ?? freeVersion(used, "", now)).trim();
  const isUsed = used.has(version);
  const next = freeVersion(used, version, now);
  const unfinished = draftWords(text);
  const asked = shops.data ? askedWords(shops.data) : null;

  function submit() {
    if (known.some((one) => one.data === undefined && !one.problem)) return setProblem({ field: null, text: "The names that were used before are still being read. Press it again in a moment." });
    const wrongName = versionProblem(version, used);
    if (wrongName) return setProblem({ field: "version", text: wrongName });
    const wrongText = textProblem(text);
    if (wrongText) return setProblem({ field: "text", text: wrongText });
    setProblem(null);
    const question = publishTheTerms({ version, text }, asked, () => {
      // Closed meanwhile: another form may be open there now.
      if (isOpen.current) onClose();
    });
    actions.ask({
      ...question,
      // Dan can close the question while it works. The form behind it then says so, and cannot be sent twice.
      async run(token, typed) {
        setBusy(true);
        try {
          return await question.run(token, typed);
        } finally {
          setBusy(false);
        }
      },
    });
  }

  async function openFile(file: File | undefined) {
    if (!file) return;
    const wrong = (text: string) => setProblem({ field: "file", text });
    // In a text file a letter takes two bytes at the most. The cloud counts one for most of them.
    if (file.size > 2 * TERMS_BYTES + 2) return wrong("That file is far too long for the terms. Is it the right one?");
    const bytes = await file.arrayBuffer().catch(() => null);
    if (!bytes) return wrong("That file could not be read. Open it again, or paste the text.");
    const words = textOfFile(new Uint8Array(bytes));
    if (words === null) return wrong("That is not a plain text file. Save the terms as plain text and open that, or paste them.");
    setText(words);
    setProblem(null);
  }

  const problemIn = (field: string) => (problem?.field === field ? problem.text : null);

  return (
    <SideSheet
      open={open}
      title="Publish a new version"
      isDirty={text !== "" || (named !== null && version !== freeVersion(used, "", now))}
      busy={busy}
      action="Publish this version"
      doing="Publishing…"
      problem={problem}
      onSubmit={submit}
      onClose={onClose}
      testId="new-terms"
    >
      <p className="type-hint text-pretty text-ink-soft">Only a version reviewed by your solicitor, with every [bracket] filled in.</p>
      {unread.length > 0 ? (
        <LoadError warn busy={unread.some((one) => one.busy)} onRetry={() => unread.forEach((one) => one.reload())}>
          Not every name that was used before could be read, so check the name yourself. {unread[0].problem}
        </LoadError>
      ) : null}
      <div className="grid justify-items-start gap-2">
        <TextField
          label="Version"
          name="version"
          mono
          className="w-full"
          hint="Owners see it. The date says most."
          value={named ?? version}
          problem={problemIn("version") ?? (isUsed ? versionProblem(version, used) : null)}
          onChange={(event) => {
            setNamed(event.target.value);
            if (problem?.field === "version") setProblem(null);
          }}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          data-autofocus={!byFinger || undefined}
          data-testid="terms-version"
        />
        {isUsed ? (
          <Button
            size="sm"
            onClick={(event) => {
              setNamed(next);
              setProblem(null);
              // The button goes.
              const field = event.currentTarget.form?.elements.namedItem("version");
              if (field instanceof HTMLElement) field.focus();
            }}
            data-testid="use-free-version"
          >
            Use {next}
          </Button>
        ) : null}
      </div>
      <TextField
        label="Open a file"
        name="file"
        type="file"
        accept=".md,.txt,text/markdown,text/plain"
        hint="Plain text, such as .md or .txt. It takes the place of the text below."
        problem={problemIn("file")}
        onClick={(event) => {
          // So that the same file can be opened again once it was corrected.
          event.currentTarget.value = "";
        }}
        onChange={(event) => void openFile(event.target.files?.[0])}
        data-testid="terms-file"
      />
      <TextArea
        label="Text"
        name="text"
        rows={14}
        hint="Owners read it exactly like this, as plain text."
        value={text}
        problem={problemIn("text") ?? (text.trim() ? textProblem(text) : null)}
        onChange={(event) => {
          setText(event.target.value);
          if (problem?.field === "text") setProblem(null);
        }}
        data-testid="terms-text"
      />
      {unfinished ? (
        <p className="notice-warn" role="status" data-testid="terms-unfinished">
          {unfinished} Owners would read it like that.
        </p>
      ) : null}
      {asked ? (
        <p className="type-hint text-pretty text-ink-soft" data-testid="terms-asked">
          {asked} cannot carry on in the dashboard until they accept it.
        </p>
      ) : null}
    </SideSheet>
  );
}
