import type { Metadata } from "next";
import { WaitlistView } from "@/components/waitlist-view";

export const metadata: Metadata = { title: "Waiting list" };

export default function Page() {
  return <WaitlistView />;
}
