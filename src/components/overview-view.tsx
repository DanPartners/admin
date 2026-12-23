"use client";

import Link from "next/link";
import { getToday, type Service } from "@/lib/api";
import { SERVICE_WORDS, servicesLine, waitingFor, waitingWords, type Waiting } from "@/lib/waiting";
import { buttonClass, Empty, Folded, Loading, PageTitle, Pill, Problem, Section, type PillTone } from "./ui";
import { useLoad } from "./use-load";

const SERVICE_TONE: Record<Service["state"], PillTone> = { ok: "ok", off: "quiet", down: "accent" };

/**
 * Overview (DAN-226) opens with what is waiting for Dan, each with the button
 * that goes to it. How the platform is comes after, in a line, and the counts
 * last. A service that is down is itself the first thing waiting.
 */
export function OverviewView() {
  const { data, problem } = useLoad(getToday);
  const waiting = data ? waitingFor(data) : [];
  const services = data?.overview.services ?? [];
  const down = services.some((service) => service.state === "down");
  return (
    <>
      <PageTitle title="Overview" lede={data ? <span data-testid="waiting-words">{waitingWords(waiting)}</span> : undefined} />
      <Problem>{problem}</Problem>
      {data ? (
        <div className="space-y-section">
          {waiting.length > 0 ? (
            <ul className="list-card" aria-label="Waiting for you" data-testid="waiting-for-you">
              {waiting.map((one) => (
                <WaitingRow key={one.key} one={one} />
              ))}
            </ul>
          ) : (
            <Empty testId="nothing-waiting">When someone asks to join, a domain is ready to connect, or a service is down, it is here.</Empty>
          )}

          <Section title="Services" testId="services">
            <p>{down ? "One of Dan's services is down. The rest are here too." : servicesLine(services)}</p>
            <div className="mt-1 -mb-2">
              <Folded summary="See each service" open={down}>
                <ul className="list-tile mt-1">
                  {services.map((service) => (
                    <li key={service.name} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3" data-testid="service" data-service={service.name} data-state={service.state}>
                      <span className="font-medium sm:w-48">{service.name}</span>
                      <Pill tone={SERVICE_TONE[service.state]}>{SERVICE_WORDS[service.state]}</Pill>
                      <span className="basis-full type-hint text-ink-soft sm:min-w-0 sm:flex-1 sm:basis-0">{service.detail}</span>
                    </li>
                  ))}
                </ul>
              </Folded>
            </div>
          </Section>

          <section aria-label="Counts" data-testid="counts">
            <div className="grid grid-cols-2 gap-3 sm:max-w-md">
              {[
                { label: "Shops", value: data.overview.counts.shops },
                { label: "Active", value: data.overview.counts.openShops },
              ].map(({ label, value }) => (
                <Link key={label} href="/shops" className="tile block px-4 py-3 transition-colors duration-150 hover:bg-tint-2" data-testid="count" data-count={label}>
                  <span className="block type-label text-ink-soft">{label}</span>
                  <span className="block type-number">{value}</span>
                </Link>
              ))}
            </div>
            <p className="mt-2 type-hint text-ink-soft">Demo and test shops are not counted. Active means Dan has not suspended it.</p>
          </section>
        </div>
      ) : problem ? null : (
        <Loading />
      )}
    </>
  );
}

function WaitingRow({ one }: { one: Waiting }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4" data-testid="waiting-for" data-what={one.key}>
      <div className="min-w-0 flex-1 basis-60">
        <h2 className="type-sub wrap-anywhere">{one.title}</h2>
        <p className="wrap-anywhere text-ink-soft">{one.note}</p>
      </div>
      {one.action ? (
        <Link href={one.action.href} className={buttonClass(one.key === "removed" ? "neutral" : "accent")}>
          {one.action.label}
        </Link>
      ) : null}
    </li>
  );
}
