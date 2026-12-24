import type { Metadata } from "next";
import { Suspense } from "react";
import { PeopleView } from "@/components/people-view";

export const metadata: Metadata = { title: "People" };

/** What it shows is in its address, which only the browser knows: so it waits for it. */
export default function Page() {
  return (
    <Suspense>
      <PeopleView />
    </Suspense>
  );
}
