"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSyncExternalStore, type MouseEvent } from "react";
import { listMemory, stepBefore } from "@/lib/list-memory";
import { pageName } from "@/lib/nav";

export type Back = {
  /** The list's own address, such as `/shops`. */
  href: string;
  /** What the list is called: "Shops". */
  label: string;
  /** The list is on this same page, so closing what is open shows it. */
  onBack?: () => void;
};

/**
 * The way back, beside the title of what was opened. It leads to where that was
 * opened from: a list, the Inbox or Home. Without that, as after a link in a
 * message, it leads to the list as it was left: its filters and the row that was
 * opened.
 */
export function BackLink({ href, label, onBack }: Back) {
  const router = useRouter();
  // The page before stays the same while this one is open.
  const before = useSyncExternalStore(noChanges, pageBefore, () => null);
  const from = before && !onBack ? new URL(before) : null;

  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    // For another tab or window.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (onBack) {
      event.preventDefault();
      onBack();
    } else if (from) {
      // The browser knows where on that page Dan was.
      event.preventDefault();
      router.back();
    } else {
      listMemory.goBackTo(href);
    }
  }

  return (
    <Link href={from ? from.pathname + from.search : listMemory.addressOf(href)} className="round" aria-label={`Back to ${(from && pageName(from.pathname)) ?? label}`} onClick={onClick} data-testid="back">
      <ArrowLeft size={18} aria-hidden />
    </Link>
  );
}

function noChanges() {
  return () => {};
}

/** The page one step back in this tab, when it is another one of this app. */
function pageBefore(): string | null {
  const address = stepBefore();
  if (!address) return null;
  const { pathname } = new URL(address);
  return pathname !== window.location.pathname && pageName(pathname) ? address : null;
}
