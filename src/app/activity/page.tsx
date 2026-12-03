"use client";

import Link from "next/link";
import { getActivity } from "@/lib/api";
import { ACTION_WORDS, when } from "@/lib/format";
import { PageTitle, Problem } from "@/components/ui";
import { useLoad } from "@/components/use-load";

export default function ActivityPage() {
  const { data, problem } = useLoad(getActivity);
  return (
    <>
      <PageTitle title="Activity" lede="Everything done in Dan's admin, and who did it, newest first. Links are never recorded." />
      <Problem>{problem}</Problem>
      {data ? (
        data.length === 0 ? (
          <p className="text-ink-soft">Nothing yet.</p>
        ) : (
          <ul className="divide-y divide-rule border-y border-rule text-sm" data-testid="activity">
            {data.map((entry, i) => (
              <li key={`${entry.at}-${i}`} className="grid grid-cols-[10rem_14rem_minmax(0,1fr)] gap-3 py-2" data-testid="activity-entry" data-action={entry.action}>
                <span className="text-ink-soft">{when(entry.at)}</span>
                <span className="truncate" title={entry.email}>
                  {entry.email}
                </span>
                <span>
                  {ACTION_WORDS[entry.action] ?? entry.action}
                  {entry.shop ? (
                    <>
                      {" "}
                      <Link href={`/shops/${encodeURIComponent(entry.shop)}`} className="font-mono text-xs underline">
                        {entry.shop}
                      </Link>
                    </>
                  ) : null}
                  {entry.detail ? <span className="text-ink-soft"> · {entry.detail}</span> : null}
                </span>
              </li>
            ))}
          </ul>
        )
      ) : problem ? null : (
        <p className="text-ink-soft">Loading…</p>
      )}
    </>
  );
}
