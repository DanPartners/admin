import type { Metadata } from "next";
import { Suspense } from "react";
import { InboxView } from "@/components/inbox-view";

export const metadata: Metadata = { title: "Inbox" };

/** What it shows is in its address, which only the browser knows: so it waits for it. */
export default function Page() {
  return (
    <Suspense>
      <InboxView />
    </Suspense>
  );
}
