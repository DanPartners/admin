import type { Metadata } from "next";
import { OverviewView } from "@/components/overview-view";

// In full: the layout beside this page names the pages under it, and not this one.
export const metadata: Metadata = { title: "Overview · Dan admin" };

export default function Page() {
  return <OverviewView />;
}
