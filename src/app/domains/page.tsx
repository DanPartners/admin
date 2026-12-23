import type { Metadata } from "next";
import { DomainsView } from "@/components/domains-view";

export const metadata: Metadata = { title: "Own domains" };

export default function Page() {
  return <DomainsView />;
}
