"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { getShops } from "@/lib/api";
import { ago, machineVersionWords, PURCHASE_WORDS, purchaseTone, shopServerWords, statusTone } from "@/lib/format";
import { PageTitle, Pill, Problem } from "@/components/ui";
import { useLoad } from "@/components/use-load";

export default function ShopsPage() {
  const { data, problem } = useLoad(getShops);
  const [search, setSearch] = useState("");
  const shown = useMemo(() => {
    const words = search.trim().toLowerCase();
    return (data ?? []).filter((shop) => !words || [shop.name, shop.addressName ?? "", shop.ownerEmail ?? "", shop.id].some((v) => v.toLowerCase().includes(words)));
  }, [data, search]);
  return (
    <>
      <PageTitle title="Shops" lede="Every shop, newest first: where it lives, its machine, its card payments and its shop server." />
      <label className="mb-4 block max-w-sm text-sm">
        Find a shop
        <input className="mt-1 block w-full border border-rule bg-paper-raised px-2 py-1.5" placeholder="Name, address name, owner email or id" value={search} onChange={(e) => setSearch(e.target.value)} data-testid="shop-search" />
      </label>
      <Problem>{problem}</Problem>
      {data ? (
        <div className="overflow-x-auto border border-rule">
          <table className="w-full min-w-[60rem] text-left text-sm">
            <thead className="bg-paper-deep text-xs tracking-wide text-ink-soft uppercase">
              <tr>
                <th className="p-2">Shop</th>
                <th className="p-2">Status</th>
                <th className="p-2">Shop server</th>
                <th className="p-2">Machine</th>
                <th className="p-2">Cards</th>
                <th className="p-2">Purchase</th>
                <th className="p-2">Owner</th>
                <th className="p-2 text-right">Today</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {shown.map((shop) => (
                <tr key={shop.id} className="bg-paper-raised hover:bg-paper" data-testid="shop-row" data-shop={shop.addressName ?? shop.id}>
                  <td className="p-2">
                    <Link href={`/shops/${encodeURIComponent(shop.addressName ?? shop.id)}`} className="font-display font-medium underline-offset-2 hover:underline">
                      {shop.name}
                    </Link>
                    <span className="block font-mono text-xs text-ink-soft">{shop.addressName ?? shop.id}</span>
                  </td>
                  <td className="p-2">
                    <Pill tone={statusTone(shop)}>{shop.status}</Pill>
                    <span className="block text-xs text-ink-soft">{shop.home.replace("_", " ")}</span>
                  </td>
                  <td className="p-2">{shopServerWords(shop)}</td>
                  <td className="p-2 text-xs">
                    {shop.shopServer.state === "on" || shop.shopServer.state === "own_machine" ? (
                      <>
                        {ago(shop.shopServer.machineSeenAt)}
                        {shop.shopServer.updateAvailable || shop.shopServer.updateRequired ? (
                          <span className="block">
                            <Pill tone={machineVersionWords(shop.shopServer).tone} testId="machine-update">
                              {shop.shopServer.updateRequired ? "Update required" : "Update available"}
                            </Pill>
                          </span>
                        ) : null}
                      </>
                    ) : (
                      "-"
                    )}
                  </td>
                  <td className="p-2 text-xs">{shop.cards.stripeReady ? (shop.cards.termsAccepted ? "On" : "Waiting for terms") : shop.cards.stripeConnected ? "Stripe not finished" : "No Stripe"}</td>
                  <td className="p-2">
                    {shop.shopServer.purchase === "none" ? <span className="text-xs text-ink-soft">-</span> : <Pill tone={purchaseTone(shop.shopServer.purchase)}>{PURCHASE_WORDS[shop.shopServer.purchase]}</Pill>}
                  </td>
                  <td className="p-2 text-xs">{shop.ownerEmail ?? "-"}</td>
                  <td className="p-2 text-right font-display">{shop.ordersToday}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length === 0 ? <p className="p-4 text-ink-soft">No shop matches.</p> : null}
        </div>
      ) : problem ? null : (
        <p className="text-ink-soft">Loading…</p>
      )}
    </>
  );
}
