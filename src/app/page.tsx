import type { Metadata } from "next";
import { HomeView } from "@/components/home-view";

// In full: the layout beside this page names the pages under it, and not this one.
export const metadata: Metadata = { title: "Home · Dan admin" };

export default function Page() {
  return <HomeView />;
}
