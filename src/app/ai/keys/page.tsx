import type { Metadata } from "next";
import { ProviderKeysView } from "@/components/provider-keys-view";

export const metadata: Metadata = { title: "Keys for Ask AI" };

export default function Page() {
  return <ProviderKeysView />;
}
