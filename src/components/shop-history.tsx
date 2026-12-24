"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { Known } from "@/lib/answers";
import { ACTIVITY_LINES, type Activity } from "@/lib/api";
import { actionWords, detailWords, when } from "@/lib/format";
import { Bones, Card } from "./card";
import { LoadError } from "./load-error";
import { ReadAt } from "./read-at";

const FIRST = 20;

/** What was done to this one shop, as far back as the log is read. Dan's own lines, never what its owner did. */
export function ShopHistory({ shopId, activity }: { shopId: string; activity: Known<Activity[]> & { reload: () => void } }) {
  const [all, setAll] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const lines = activity.data?.filter((line) => line.shop === shopId);
  const oldest = activity.data?.at(-1);

  // The button that asked for the rest goes, so the first of them gets its focus.
  useLayoutEffect(() => {
    const line = all && list.current?.children[FIRST];
    if (line instanceof HTMLElement) line.focus({ preventScroll: true });
  }, [all]);

  return (
    <Card title="What was done to it" testId="shop-history">
      {activity.problem ? (
        <LoadError busy={activity.busy} onRetry={activity.reload}>
          The log could not be read{lines ? " again" : ""}. {activity.problem}
        </LoadError>
      ) : null}
      {lines === undefined ? (
        activity.problem ? null : (
          <Bones rows={5} />
        )
      ) : lines.length === 0 ? (
        <p className="card-none">
          Nothing among the last {ACTIVITY_LINES} lines of the whole log.{oldest ? ` The oldest line there is from ${when(oldest.at)}.` : ""}
        </p>
      ) : (
        <>
          <ol className="time-line" ref={list}>
            {(all ? lines : lines.slice(0, FIRST)).map((line, index) => (
              <li key={`${line.at} ${line.action} ${index}`} tabIndex={-1} data-testid="activity-entry" data-action={line.action} data-shop={shopId}>
                <strong>{actionWords(line.action)}</strong>
                {line.detail ? <p>{detailWords(line)}</p> : null}
                <span className="meta">
                  {when(line.at)}, {line.email}
                </span>
              </li>
            ))}
          </ol>
          {!all && lines.length > FIRST ? (
            <button type="button" className="card-more" onClick={() => setAll(true)} data-testid="more-history">
              Show all {lines.length}
            </button>
          ) : null}
          {oldest ? (
            <p className="card-note">
              From the last {ACTIVITY_LINES} lines of the whole log, back to {when(oldest.at)}.
            </p>
          ) : null}
        </>
      )}
      <ReadAt at={activity.readAt} busy={activity.busy} onAgain={activity.reload} what="the log" />
    </Card>
  );
}
