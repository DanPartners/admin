"use client";

import { useEffect, useRef, useState } from "react";
import { problemOf } from "@/lib/answers";
import type { OneShop } from "@/lib/api";
import { counted, money } from "@/lib/format";
import { notices } from "@/lib/notices";
import { fetchOrdersFile, longestDays, makeOrdersFile, saveFile, type Days } from "@/lib/orders-file";
import { useAdmin } from "./admin-context";
import { Breaks } from "./breaks";
import { SideSheet } from "./side-sheet";
import { TextField } from "./ui";
import type { FormProblem } from "./use-problem-focus";

/** What is wrong with the days, at the field it is about. Whether they are too many is the cloud's to say. */
function wrongWith({ from, to }: Days): FormProblem | null {
  if (!from) return { field: "from", text: "Choose the first day." };
  if (!to) return { field: "to", text: "Choose the last day." };
  return to < from ? { field: "to", text: "The last day is before the first." } : null;
}

/**
 * A shop's orders as a file, for an owner who asks and cannot sign in (DAN-318).
 * Whoever is not suspended has it in their own dashboard, under Sales. The page
 * makes a new one each time it opens.
 */
export function OrdersFile({ shop, open, onClose }: { shop: Pick<OneShop, "id" | "name" | "ownerEmail">; open: boolean; onClose: () => void }) {
  const { act } = useAdmin();
  const [days, setDays] = useState(() => longestDays(Date.now()));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<FormProblem | null>(null);
  const isOpen = useRef(open);
  useEffect(() => {
    isOpen.current = open;
  }, [open]);

  async function get() {
    const wrong = wrongWith(days);
    if (wrong) return setProblem(wrong);
    setBusy(true);
    setProblem(null);
    try {
      const made = await act((token) => makeOrdersFile(token, shop.id, days));
      const count = made.orderCount + made.cancelledCount;
      if (count === 0) {
        if (isOpen.current) setProblem({ field: null, text: `${shop.name} has no order on those days, so there is no file.` });
        return;
      }
      const { name, file } = await fetchOrdersFile(made.link);
      saveFile(name, file);
      // Closed meanwhile: another form may be open there now.
      if (isOpen.current) onClose();
      const cancelled = made.cancelledCount > 0 ? `, and ${made.cancelledCount} cancelled` : "";
      notices.say(`Downloaded: ${counted(made.orderCount, "order")}, ${money(made.totalPence)} in total${cancelled}. Send the file only to ${shop.ownerEmail ?? "the email its owner signs in with"}.`, { stays: true });
    } catch (error) {
      const { problem: text, code } = problemOf(error);
      // Closed while it was being made: the frame says it then.
      if (isOpen.current) setProblem({ text, field: code === "period_too_long" ? "from" : null });
      else notices.say(`The orders of ${shop.name} were not downloaded. ${text}`, { tone: "bad" });
    } finally {
      setBusy(false);
    }
  }

  const field = (name: keyof Days) => ({
    name,
    type: "date",
    value: days[name],
    readOnly: busy,
    problem: problem?.field === name ? problem.text : null,
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      const { value } = event.target;
      setDays((now) => ({ ...now, [name]: value }));
      setProblem(null);
    },
    "data-testid": `orders-file-${name}`,
  });

  return (
    <SideSheet
      open={open}
      title={`The orders of ${shop.name}`}
      isDirty={false}
      busy={busy}
      action="Download"
      doing="Making the file…"
      problem={problem}
      onSubmit={() => void get()}
      onClose={onClose}
      testId="orders-file"
    >
      <p className="type-hint text-ink-soft">
        For an owner who asks for a copy and cannot sign in. An owner who can sign in has it on the dashboard, under Sales. The shop stays as it is, and its own Activity says that Dan support made the file.
      </p>
      <p className="type-hint text-ink-soft">
        Every order of these days is in one file, for Excel or Numbers, with no customer&apos;s name, phone number, address or note. Send it only to{" "}
        {shop.ownerEmail ? (
          <strong>
            <Breaks text={shop.ownerEmail} />
          </strong>
        ) : (
          "the email its owner signs in with"
        )}
        .
      </p>
      <div className="grid-2">
        <TextField label="First day" {...field("from")} />
        <TextField label="Last day" {...field("to")} />
      </div>
    </SideSheet>
  );
}
