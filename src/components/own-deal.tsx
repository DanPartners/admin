"use client";

import { useEffect, useRef, useState } from "react";
import { problemOf } from "@/lib/answers";
import { setDeal, type Deal, type OneShop } from "@/lib/api";
import { basisPoints, dealText, pence } from "@/lib/format";
import { notices } from "@/lib/notices";
import { useAdmin } from "./admin-context";
import { SideSheet } from "./side-sheet";
import { TextField } from "./ui";
import { useMediaQuery } from "./use-media-query";
import type { FormProblem } from "./use-problem-focus";

type Typed = Record<"percent" | "fixed" | "cap" | "free" | "offerOrders" | "offerMonths", string>;

/** To begin with, what the shop has now. A shop with no deal has nothing filled in that somebody could overlook. */
function startOf({ ownDeal, acceptedDeal }: OneShop["cards"]): Typed {
  const deal = ownDeal ?? acceptedDeal;
  if (!deal) return { percent: "", fixed: "", cap: "", free: "0", offerOrders: "0", offerMonths: "0" };
  return {
    percent: String(deal.percentBp / 100),
    fixed: (deal.fixedPence / 100).toFixed(2),
    cap: (deal.capPence / 100).toFixed(2),
    free: String(deal.freeCardOrders),
    offerOrders: String(deal.offerOrdersPerMonth),
    offerMonths: String(deal.offerMonths),
  };
}

const wholeNumber = (typed: string) => (/^\d{1,6}$/.test(typed.trim()) ? Number(typed) : null);

/** What was typed as a deal, or the first field that cannot be read. Whether the deal makes sense is the cloud's to say. */
function readDeal(typed: Typed): { deal: Deal } | { problem: FormProblem } {
  const percentBp = basisPoints(typed.percent);
  if (percentBp === null) return { problem: { field: "percent", text: "A number from 0 to 20, such as 0.5." } };
  const fixedPence = pence(typed.fixed);
  if (fixedPence === null) return { problem: { field: "fixed", text: "An amount from 0 to 50 pounds, such as 0.10." } };
  const capPence = pence(typed.cap);
  if (capPence === null) return { problem: { field: "cap", text: "An amount from 0 to 50 pounds, such as 1.00." } };
  const freeCardOrders = wholeNumber(typed.free);
  if (freeCardOrders === null) return { problem: { field: "free", text: "A whole number, 0 for none." } };
  const offerOrdersPerMonth = wholeNumber(typed.offerOrders);
  if (offerOrdersPerMonth === null) return { problem: { field: "offerOrders", text: "A whole number, 0 for none." } };
  const offerMonths = wholeNumber(typed.offerMonths);
  if (offerMonths === null) return { problem: { field: "offerMonths", text: "A whole number, 0 for none." } };
  return { deal: { percentBp, fixedPence, capPence, freeCardOrders, offerOrdersPerMonth, offerMonths } };
}

/**
 * A deal for this shop alone. It says in words what the numbers come to before
 * it is saved, and it does nothing until the shop's owner accepts it. The page
 * makes a new one each time it opens, so it starts from the deal of that moment.
 */
export function OwnDeal({ shop, open, onClose }: { shop: OneShop; open: boolean; onClose: () => void }) {
  const { act } = useAdmin();
  const [start] = useState(() => startOf(shop.cards));
  const [typed, setTyped] = useState(start);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<FormProblem | null>(null);
  // A finger does not get the keyboard at once: it would cover half of the form.
  const byFinger = useMediaQuery("(any-pointer: coarse)");
  const isOpen = useRef(open);
  useEffect(() => {
    isOpen.current = open;
  }, [open]);

  const read = readDeal(typed);
  const isDirty = (Object.keys(start) as (keyof Typed)[]).some((field) => typed[field] !== start[field]);

  async function save() {
    if ("problem" in read) return setProblem(read.problem);
    setBusy(true);
    setProblem(null);
    try {
      await act((token) => setDeal(token, shop.id, read.deal));
      // Closed meanwhile: another form may be open there now.
      if (isOpen.current) onClose();
      notices.say(`${shop.name} has a deal of its own. It counts once its owner accepts it, under Settings, Account, Dan Plan.`, { stays: true });
    } catch (error) {
      const { problem: text } = problemOf(error);
      // Closed while it was being saved: the frame says it then.
      if (isOpen.current) setProblem({ text, field: null });
      else notices.say(`The deal of ${shop.name} was not saved. ${text}`, { tone: "bad" });
    } finally {
      setBusy(false);
    }
  }

  function field(name: keyof Typed) {
    return {
      name,
      value: typed[name],
      problem: problem?.field === name ? problem.text : null,
      readOnly: busy,
      autoComplete: "off",
      onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
        const { value } = event.target;
        setTyped((now) => ({ ...now, [name]: value }));
        if (problem?.field === name) setProblem(null);
      },
    };
  }

  return (
    <SideSheet
      open={open}
      title={`A deal for ${shop.name}`}
      isDirty={isDirty}
      busy={busy}
      action="Set this deal"
      doing="Saving…"
      problem={problem}
      onSubmit={() => void save()}
      onClose={onClose}
      testId="own-deal"
    >
      <p className="type-hint text-ink-soft">
        For this shop alone, in place of the standard deal. The owner is asked to accept it under Settings, Account, Dan Plan; until then the deal they accepted
        applies. Going back to the standard deal cannot be done here yet.
      </p>
      <div className="grid-2">
        <TextField label="Percent" hint="Such as 0.5" inputMode="decimal" {...field("percent")} data-autofocus={!byFinger || undefined} />
        <TextField label="Fixed, £" hint="Such as 0.10" inputMode="decimal" {...field("fixed")} />
        <TextField label="At most, £" hint="Such as 1.00. With 0 there is no fee" inputMode="decimal" {...field("cap")} />
        <TextField label="First orders free" hint="Paid online, ever. Usually 0" inputMode="numeric" {...field("free")} />
        <TextField label="Free orders a month" hint="The launch offer. 0 for none" inputMode="numeric" {...field("offerOrders")} />
        <TextField label="For how many months" hint="From joining. 0 for none" inputMode="numeric" {...field("offerMonths")} />
      </div>
      <p className="notice" role="status" data-testid="own-deal-words">
        {"deal" in read ? `In words: ${dealText(read.deal)}.` : "Fill in the numbers to see the deal in words."}
      </p>
    </SideSheet>
  );
}
