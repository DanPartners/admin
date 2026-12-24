"use client";

import { Ellipsis } from "lucide-react";
import { useRef, useState } from "react";
import { ActionMenu, type MenuAction } from "./action-menu";
import { Layer } from "./layer";

/**
 * The round button with three dots, and the menu it opens. What stops something
 * or takes it away is only here, never one press away (DAN-226), and still asks.
 */
export function MoreMenu({
  label,
  actions,
  className = "",
  testId = "more",
}: {
  /** What it is more of, for a screen reader: "More for Lotus House". */
  label: string;
  actions: readonly MenuAction[];
  className?: string;
  testId?: string;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  if (actions.length === 0) return null;
  return (
    <>
      <button ref={button} type="button" className={`round ${className}`} aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(true)} data-testid={testId}>
        <Ellipsis size={18} aria-hidden />
      </button>
      <Layer open={open} onClose={() => setOpen(false)} kind="menu" label={label} from={button} testId={`${testId}-menu`}>
        <ActionMenu label={label} actions={actions} onDone={() => setOpen(false)} />
      </Layer>
    </>
  );
}
