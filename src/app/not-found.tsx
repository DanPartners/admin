import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/button-style";

export const metadata: Metadata = { title: "Not here" };

export default function NotFound() {
  return (
    <div className="py-6">
      <h1 className="type-page">Not here</h1>
      <p className="mt-2 type-lede text-ink-soft">There is no page at this address.</p>
      <p className="mt-6">
        <Link href="/" className={buttonClass("neutral")}>
          Back to Overview
        </Link>
      </p>
    </div>
  );
}
