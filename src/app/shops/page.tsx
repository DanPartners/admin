import type { Metadata } from "next";
import { Suspense } from "react";
import { ShopsView } from "@/components/shops-view";

export const metadata: Metadata = { title: "Shops" };

/** What it shows is in its address, which only the browser knows: so it waits for it. */
export default function Page() {
  return (
    <Suspense>
      <ShopsView />
    </Suspense>
  );
}
