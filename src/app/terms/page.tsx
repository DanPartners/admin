import type { Metadata } from "next";
import { TermsView } from "@/components/terms-view";

export const metadata: Metadata = { title: "Terms" };

export default function Page() {
  return <TermsView />;
}
