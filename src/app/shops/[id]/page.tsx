import type { Metadata } from "next";
import { Suspense } from "react";
import { ShopView } from "@/components/shop-view";

type Props = { params: Promise<{ id: string }> };

/** Each page is made when it is first asked for, and then kept: it holds only what is in its own address. So the next time it opens at once. */
export function generateStaticParams(): { id: string }[] {
  return [];
}

/** The tab says the shop by its address name, which is in the page's own address: its name is known only to a browser that is signed in. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: decodeURIComponent((await params).id) };
}

/**
 * Which part of it is open is in its address, which only the browser knows: so
 * it waits for it. With the key, a shop opened from another one by Search starts
 * as a new page: its figures, its forms and its place are its own.
 */
export default async function Page({ params }: Props) {
  const { id } = await params;
  return (
    <Suspense>
      <ShopView key={id} shopId={decodeURIComponent(id)} />
    </Suspense>
  );
}
