import type { Metadata } from "next";
import { Suspense } from "react";
import { ActivityView } from "@/components/activity-view";

export const metadata: Metadata = { title: "Activity" };

/** What it shows is in its address, which only the browser knows: so it waits for it. */
export default function Page() {
  return (
    <Suspense>
      <ActivityView />
    </Suspense>
  );
}
