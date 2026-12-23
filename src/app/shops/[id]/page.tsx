import type { Metadata } from "next";
import { ShopView } from "@/components/shop-view";

type Props = { params: Promise<{ id: string }> };

/** The tab says the shop by its address name, which is in the page's own address: its name is known only to a browser that is signed in. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: decodeURIComponent((await params).id) };
}

export default async function Page({ params }: Props) {
  return <ShopView shopId={decodeURIComponent((await params).id)} />;
}
