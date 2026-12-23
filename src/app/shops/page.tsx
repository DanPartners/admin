import type { Metadata } from "next";
import { ShopsView } from "@/components/shops-view";

export const metadata: Metadata = { title: "Shops" };

export default function Page() {
  return <ShopsView />;
}
