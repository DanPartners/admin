import type { Metadata } from "next";
import { AskAiView } from "@/components/ask-ai-view";

export const metadata: Metadata = { title: "Ask AI" };

export default function Page() {
  return <AskAiView />;
}
