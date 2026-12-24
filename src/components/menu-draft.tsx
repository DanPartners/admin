"use client";

import { useEffect, useRef, useState } from "react";
import { problemOf } from "@/lib/answers";
import { draftShopMenuCsv, MAX_MENU_CSV_BYTES, MCP_URL } from "@/lib/api";
import { notices } from "@/lib/notices";
import { useAdmin } from "./admin-context";
import { Breaks } from "./breaks";
import { SideSheet } from "./side-sheet";
import { TextField } from "./ui";
import type { FormProblem } from "./use-problem-focus";

/**
 * A menu for the shop as a draft (DAN-144), from a file in Dan's own columns.
 * Its owner checks it and publishes it, so nothing here reaches a customer. The
 * page makes a new one each time it opens.
 */
export function MenuDraft({ shop, open, onClose }: { shop: { id: string; name: string }; open: boolean; onClose: () => void }) {
  const { act } = useAdmin();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<FormProblem | null>(null);
  const isOpen = useRef(open);
  useEffect(() => {
    isOpen.current = open;
  }, [open]);

  async function save() {
    if (!file) return setProblem({ text: "Choose the CSV file first.", field: "csv" });
    if (file.size > MAX_MENU_CSV_BYTES) return setProblem({ text: "That file is over 1 MB.", field: "csv" });
    setBusy(true);
    setProblem(null);
    const csv = await file.text().catch(() => null);
    if (csv === null) {
      setBusy(false);
      // A browser does not read a file that was saved again since.
      return setProblem({ text: "The file has changed since you chose it. Choose it again.", field: "csv" });
    }
    try {
      const draft = await act((token) => draftShopMenuCsv(token, shop.id, csv, file.name));
      // Closed meanwhile: another form may be open there now.
      if (isOpen.current) onClose();
      notices.say(`${draft.summary} The owner publishes it on the Menu page (Catalogue in an e-commerce shop).`, { stays: true });
    } catch (error) {
      const { problem: text } = problemOf(error);
      // Closed while it was being saved: the frame says it then.
      if (isOpen.current) setProblem({ text, field: null });
      else notices.say(`The menu draft for ${shop.name} was not saved. ${text}`, { tone: "bad" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <SideSheet
      open={open}
      title={`A menu draft for ${shop.name}`}
      isDirty={file !== null}
      busy={busy}
      action="Save as a draft"
      doing="Saving…"
      problem={problem}
      onSubmit={() => void save()}
      onClose={onClose}
      testId="menu-draft"
    >
      <p className="type-hint text-ink-soft">
        A CSV in Dan&apos;s menu columns becomes a draft on the shop&apos;s Menu page (Catalogue in an e-commerce shop), matched against its menu. The owner
        checks it and publishes it: nothing reaches customers until they do.
      </p>
      <TextField
        label="CSV file"
        name="csv"
        type="file"
        accept=".csv,text/csv"
        hint="Columns: number, name_en, name_zh, price, category_en, category_zh, allergens, description_en, includes, sold_out. Up to 1 MB."
        problem={problem?.field === "csv" ? problem.text : null}
        onClick={(event) => {
          if (busy) return event.preventDefault();
          // So that the same file can be chosen again once it was corrected.
          event.currentTarget.value = "";
          setFile(null);
        }}
        onChange={(event) => {
          setFile(event.target.files?.[0] ?? null);
          setProblem(null);
        }}
        data-autofocus
        data-testid="menu-draft-csv"
      />
      <p className="type-hint text-ink-soft">
        For a photo, PDF or web page, read it with Claude Code and the admin MCP&apos;s draft_shop_menu (
        <span className="font-mono">
          <Breaks text={MCP_URL} />
        </span>
        ).
      </p>
    </SideSheet>
  );
}
