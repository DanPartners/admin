"use client";

import { useSyncExternalStore } from "react";
import { atOrOn } from "@/lib/format";
import { sentLinks } from "@/lib/sent-links";
import { CopyButton } from "./copy-button";
import { useNow } from "./use-now";

/** The cloud's clock and this device's own may differ by as much. */
const CLOCKS_MS = 60_000;

/** "Invite emailed at 18:42", with the link to copy, if Dan may have it, for somebody who says it has not come. Where that person or that shop is open, and only while the link works. */
export function SentLinkLine({
  of,
  name,
  newestAt = null,
}: {
  of: string;
  name: "Invite" | "Reset link";
  /** When the cloud made the newest one, where it says so: one from another device, made after this one, has stopped it. */
  newestAt?: string | null;
}) {
  const now = useNow();
  const sent = useSyncExternalStore(
    sentLinks.subscribe,
    () => sentLinks.of(of),
    () => null,
  );
  if (!sent || (newestAt && Date.parse(newestAt) - Date.parse(sent.at) > CLOCKS_MS)) return null;
  return (
    <p className="card-note sent-link" data-testid="sent-link">
      {name} emailed {atOrOn(sent.at, now)} {sent.link ? <CopyButton value={sent.link} label="Copy the link" size="sm" /> : null}
    </p>
  );
}
