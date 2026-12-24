"use client";

import { useSyncExternalStore } from "react";
import { clock } from "@/lib/format";
import { sentLinks } from "@/lib/sent-links";
import { CopyButton } from "./copy-button";

/** "Invite emailed at 18:42", with the link to copy for somebody who says it has not come. Where that person or that shop is open. */
export function SentLinkLine({ of, name }: { of: string; name: "Invite" | "Reset link" }) {
  const sent = useSyncExternalStore(
    sentLinks.subscribe,
    () => sentLinks.of(of),
    () => null,
  );
  if (!sent) return null;
  return (
    <p className="card-note sent-link" data-testid="sent-link">
      {name} emailed at {clock(sent.at)} <CopyButton value={sent.link} label="Copy the link" size="sm" />
    </p>
  );
}
