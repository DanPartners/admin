import type { Metadata } from "next";
import { PersonView } from "@/components/person-view";

/** Never their email: a tab's name is kept in the browser's history, and so is the address, which has a short code instead. */
export const metadata: Metadata = { title: "A person" };

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  return <PersonView code={(await params).code} />;
}
