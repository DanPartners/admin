import type { Metadata } from "next";
import { PutOnPhoneView } from "@/components/put-on-phone-view";

export const metadata: Metadata = { title: "Put on this phone" };

export default function Page() {
  return <PutOnPhoneView />;
}
