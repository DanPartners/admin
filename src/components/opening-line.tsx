"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { opening } from "@/lib/opening";

/** A thin line along the top while the next page is on its way. A screen reader hears that page's name once it is there. */
export function OpeningLine() {
  const isOn = useSyncExternalStore(opening.subscribe, opening.read, () => false);
  const pathname = usePathname();
  const search = useSearchParams().toString();
  useEffect(() => opening.done(), [pathname, search]);
  return isOn ? <div className="opening" aria-hidden data-testid="opening" /> : null;
}
