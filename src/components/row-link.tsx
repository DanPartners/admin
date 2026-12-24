"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentProps } from "react";

/** A link to one of many. Its page is fetched as the pointer or a finger comes to it, and not for every row that is in view. */
export function RowLink({ href, ...rest }: Omit<ComponentProps<typeof Link>, "href" | "prefetch"> & { href: string }) {
  const router = useRouter();
  const ahead = () => router.prefetch(href);
  return <Link {...rest} href={href} prefetch={false} onMouseEnter={ahead} onTouchStart={ahead} />;
}
