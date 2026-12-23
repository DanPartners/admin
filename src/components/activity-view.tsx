"use client";

import Link from "next/link";
import { getActivity } from "@/lib/api";
import { ACTION_WORDS, when } from "@/lib/format";
import { Empty, Loading, PageTitle, Problem } from "./ui";
import { useLoad } from "./use-load";

export function ActivityView() {
  const { data, problem } = useLoad(getActivity);
  return (
    <>
      <PageTitle title="Activity" lede="Everything done in Dan's admin, and who did it, newest first. Links are never recorded." />
      <Problem>{problem}</Problem>
      {data ? (
        data.length === 0 ? (
          <Empty testId="no-activity">Nothing has been done in Dan&apos;s admin yet.</Empty>
        ) : (
          <ul className="list-card" data-testid="activity">
            {data.map((entry, i) => (
              <li key={`${entry.at}-${i}`} className="grid gap-x-4 gap-y-0.5 py-3 md:grid-cols-[minmax(0,1fr)_15rem]" data-testid="activity-entry" data-action={entry.action}>
                <p className="wrap-anywhere">
                  <span className="font-medium">{ACTION_WORDS[entry.action] ?? entry.action}</span>
                  {entry.shop ? (
                    <>
                      {" "}
                      <Link href={`/shops/${encodeURIComponent(entry.shop)}`} className="text-link font-mono text-sm">
                        {entry.shop}
                      </Link>
                    </>
                  ) : null}
                  {entry.detail ? <span className="text-ink-soft"> · {entry.detail}</span> : null}
                </p>
                <p className="type-hint wrap-anywhere text-ink-soft md:text-right">
                  <span className="md:block">{when(entry.at)}</span>
                  <span className="md:hidden"> · </span>
                  <span className="md:block">{entry.email}</span>
                </p>
              </li>
            ))}
          </ul>
        )
      ) : problem ? null : (
        <Loading />
      )}
    </>
  );
}
