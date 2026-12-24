import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/button-style";
import { Head } from "@/components/head";

export const metadata: Metadata = { title: "Not here" };

export default function NotFound() {
  return (
    <div className="stack">
      <Head title="Not here">
        <p>There is no page at this address. Search finds any shop, person or page.</p>
      </Head>
      <p>
        <Link href="/" className={buttonClass("neutral")}>
          Go to Home
        </Link>
      </p>
    </div>
  );
}
