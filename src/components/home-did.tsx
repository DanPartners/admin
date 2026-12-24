"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { Known } from "@/lib/answers";
import type { Activity } from "@/lib/api";
import { actionWords, ago, detailWords } from "@/lib/format";
import { ACTIVITY, DEMOS, SHOPS, WAITLIST } from "@/lib/questions";
import { personPath } from "@/lib/person";
import { shopPath } from "@/lib/shop";
import { Bones, Card } from "./card";
import { LoadError } from "./load-error";
import { RowLink } from "./row-link";
import { useAnswer } from "./use-answer";
import { useNow } from "./use-now";

const ROWS = 3;

/** The last things that were done in Dan's admin. Signing in is left out: it changes nothing, and it would fill the card every morning. */
export function HomeDid() {
  const activity = useAnswer(ACTIVITY);
  const shops = useAnswer(SHOPS);
  const waitlist = useAnswer(WAITLIST);
  const now = useNow();
  const done = activity.data?.filter(({ action }) => action !== "signed_in").slice(0, ROWS);
  // A line has only the shop's id. The demos are asked for when one of these is none of the shops.
  const isShop = (id: string) => shops.data?.some((shop) => shop.id === id);
  const needsDemos = Boolean(shops.data && done?.some(({ shop }) => shop && !isShop(shop)));
  const demos = useAnswer(needsDemos ? DEMOS : null);
  const places = [...(shops.data ?? []), ...(demos.data ?? [])];
  // Until these are read a line would say less, and lead elsewhere.
  const needs = done?.flatMap<Known<unknown>>(({ shop, action }) => (shop ? [shops] : action === "invited" ? [waitlist] : [])) ?? [];
  const reading = [...needs, ...(needsDemos ? [demos] : [])].some((one) => one.data === undefined && !one.problem);

  function lineOf(entry: Activity): { about: string; href: string } {
    const shop = places.find(({ id }) => id === entry.shop);
    const detail = detailWords(entry);
    if (shop) return { about: [detail.startsWith(shop.name) ? "" : shop.name, detail].filter(Boolean).join(", "), href: shopPath(shop) };
    if (entry.action !== "invited") return { about: detail, href: "/activity" };
    // An address that has left the list has left the log too (DAN-250).
    if (!entry.detail) return { about: "somebody who has since left the list", href: "/activity" };
    return { about: entry.detail, href: waitlist.data?.some(({ email }) => email === entry.detail) ? personPath(entry.detail) : "/activity" };
  }

  return (
    <Card title="Last done" testId="last-done">
      {activity.problem ? (
        <LoadError busy={activity.busy} onRetry={activity.reload}>
          What was done last could not be read{activity.data ? " again" : ""}. {activity.problem}
        </LoadError>
      ) : null}
      {done === undefined && activity.problem ? null : done === undefined || reading ? (
        <Bones rows={ROWS} />
      ) : done.length > 0 ? (
        <ul className="small-list">
          {done.map((entry, at) => {
            const { about, href } = lineOf(entry);
            return (
              <li key={`${entry.at}-${at}`} data-testid="activity-entry" data-action={entry.action}>
                <RowLink href={href} className="row-name">
                  {actionWords(entry.action)} <span className="is-quiet">{about}</span>
                </RowLink>
                <span className="small-end is-quiet">{ago(entry.at, now)}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="card-none">Nothing has been done in Dan&apos;s admin yet.</p>
      )}
      <Link href="/activity" prefetch={false} className="home-more">
        All activity
        <ChevronRight size={16} aria-hidden />
      </Link>
    </Card>
  );
}
