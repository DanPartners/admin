"use client";

import Link from "next/link";
import { getOverview } from "@/lib/api";
import { PageTitle, Pill, Problem } from "@/components/ui";
import { useLoad } from "@/components/use-load";

export default function OverviewPage() {
  const { data, problem } = useLoad(getOverview);
  return (
    <>
      <PageTitle title="Overview" lede="The Dan cloud's services, and the numbers that need Dan." />
      <Problem>{problem}</Problem>
      {data ? (
        <>
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-5" aria-label="Counts" data-testid="counts">
            {[
              ["Shops", data.counts.shops, "/shops"],
              ["Active", data.counts.openShops, "/shops"],
              ["Shop servers on", data.counts.shopServersOn, "/shops"],
              ["Payments failed", data.counts.paymentsFailed, "/shops"],
              ["Waiting to join", data.counts.waitingToJoin, "/waitlist"],
            ].map(([label, value, href]) => (
              <Link key={label as string} href={href as string} className="border border-rule bg-paper-raised p-3 hover:bg-paper-deep" data-testid="count" data-count={label as string}>
                <span className="block text-xs tracking-wide text-ink-soft uppercase">{label}</span>
                <span className={`block font-display text-3xl font-medium ${label === "Payments failed" && Number(value) > 0 ? "text-accent" : ""}`}>{value}</span>
              </Link>
            ))}
          </section>
          <section className="mt-8" aria-labelledby="services-title">
            <h2 id="services-title" className="mb-3 font-display text-xl font-medium">
              Services
            </h2>
            <ul className="divide-y divide-rule border-y border-rule">
              {data.services.map((service) => (
                <li key={service.name} className="flex flex-wrap items-baseline gap-3 py-3" data-testid="service" data-service={service.name}>
                  <span className="w-48 shrink-0 font-display font-medium">{service.name}</span>
                  <Pill tone={service.state}>{service.state}</Pill>
                  <span className="min-w-0 flex-1 text-sm text-ink-soft">{service.detail}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : problem ? null : (
        <p className="text-ink-soft">Loading…</p>
      )}
    </>
  );
}
