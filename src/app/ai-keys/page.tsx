import type { Metadata } from "next";
import { AiKeysView } from "@/components/ai-keys-view";

export const metadata: Metadata = { title: "AI keys" };

export default function Page() {
  return <AiKeysView />;
}
