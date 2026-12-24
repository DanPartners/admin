"use client";

import { FileX2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import type { Shop, Terms } from "@/lib/api";
import { counted, when } from "@/lib/format";
import { SHOPS, TERMS } from "@/lib/questions";
import { shopPath } from "@/lib/shop";
import { acceptanceOf, draftWords } from "@/lib/terms";
import { useAdmin } from "./admin-context";
import { withdrawTheTerms } from "./asks";
import { Bones, Card } from "./card";
import { Head } from "./head";
import { LoadError } from "./load-error";
import { MoreMenu } from "./more-menu";
import { PublishTerms } from "./publish-terms";
import { ReadAt } from "./read-at";
import { Button } from "./ui";
import { useAnswer } from "./use-answer";
import { useFocusAfter } from "./use-focus-after";
import { useIsCut } from "./use-is-cut";

/**
 * Dan's terms for shops (DAN-73): the version in force, and which real shops
 * have not accepted it yet. A new version asks every owner again, so it is
 * written in a form at the side and then asked once more.
 */
export function TermsView() {
  const terms = useAnswer(TERMS);
  const shops = useAnswer(SHOPS);
  // Each opening of the form is a new one, so it starts empty. The one before it may still be at work.
  const [form, setForm] = useState({ open: false, times: 0 });
  const publish = () => setForm(({ times }) => ({ open: true, times: times + 1 }));
  const inForce = terms.data;

  return (
    <div className="stack">
      <Head
        title="Terms"
        actions={
          <>
            <Button variant="accent" className="not-on-phone" onClick={publish} data-testid="publish-terms">
              Publish a new version
            </Button>
            {inForce ? <MoreForTerms version={inForce.version} /> : null}
          </>
        }
      >
        <p>What every shop agrees to. Whoever joins accepts the version in force, and an owner who has not accepted it is asked before they carry on in the dashboard.</p>
      </Head>
      <Button variant="accent" className="on-phone w-full" onClick={publish}>
        Publish a new version
      </Button>
      {terms.problem ? (
        <LoadError busy={terms.busy} onRetry={terms.reload}>
          The terms could not be read{inForce === undefined ? "" : " again"}. {terms.problem}
        </LoadError>
      ) : null}
      {inForce === null ? (
        <section className="page-note" data-testid="terms-none">
          <TriangleAlert size={18} aria-hidden />
          <div>
            <h2>No terms are in force</h2>
            <p>Nobody is asked to accept anything, and no shop can start taking cards, until you publish a version.</p>
          </div>
        </section>
      ) : inForce ? (
        <div className="record is-terms">
          <div className="record-beside">
            <InForce terms={inForce} />
            <Accepted
              version={inForce.version}
              shops={shops}
              onAgain={() => {
                terms.reload();
                shops.reload();
              }}
            />
          </div>
          <div>
            <TermsText text={inForce.text} />
          </div>
        </div>
      ) : terms.problem ? null : (
        <div className="record is-terms">
          <div className="record-beside">
            <Card title="In force">
              <Bones rows={2} />
            </Card>
          </div>
          <div>
            <Card title="What owners read">
              <Bones rows={8} />
            </Card>
          </div>
        </div>
      )}
      {form.times > 0 ? <PublishTerms key={form.times} open={form.open} onClose={() => setForm((now) => ({ ...now, open: false }))} /> : null}
    </div>
  );
}

/** It goes with the last version, and takes the focus along. The page has that then. */
function MoreForTerms({ version }: { version: string }) {
  const { actions } = useAdmin();
  const here = useRef<HTMLDivElement>(null);
  useFocusAfter(here, "[data-more]");
  return (
    <div ref={here} className="contents" data-more>
      <MoreMenu
        label="More for the terms"
        actions={[{ label: "Withdraw this version", icon: FileX2, danger: true, onChoose: () => actions.ask(withdrawTheTerms(version)), testId: "withdraw-terms" }]}
      />
    </div>
  );
}

function InForce({ terms: { version, publishedAt, text } }: { terms: Terms }) {
  const unfinished = draftWords(text);
  return (
    <Card title="In force" testId="terms-in-force">
      {unfinished ? (
        <div className="problem-line" data-testid="terms-looks-draft">
          <TriangleAlert size={18} aria-hidden />
          <p>
            <strong>This looks like a draft.</strong> {unfinished} Owners are being asked to accept it. Withdraw it, then publish the finished text.
          </p>
        </div>
      ) : null}
      <dl className="lines">
        <div>
          <dt>Version</dt>
          <dd className="font-mono">{version}</dd>
        </div>
        <div>
          <dt>Published</dt>
          <dd>{when(publishedAt)}</dd>
        </div>
      </dl>
    </Card>
  );
}

const FIRST = 8;

/** Which real shops have not accepted this version. Each name leads to the shop: that is where Dan sees how to reach its owner. */
function Accepted({ version, shops, onAgain }: { version: string; shops: ReturnType<typeof useAnswer<Shop[]>>; onAgain: () => void }) {
  const [all, setAll] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const known = shops.data && acceptanceOf(shops.data, version);

  // The button that asked for the rest goes, so the first of them gets its focus.
  useLayoutEffect(() => {
    if (all) list.current?.children[FIRST]?.querySelector("a")?.focus({ preventScroll: true });
  }, [all]);

  return (
    <Card title={known?.real ? `Accepted by ${known.accepted} of ${counted(known.real, "real shop")}` : "Who has accepted it"} testId="terms-accepted">
      {shops.problem ? (
        <LoadError busy={shops.busy} onRetry={shops.reload}>
          The shops could not be read{known ? " again" : ""}. {shops.problem}
        </LoadError>
      ) : null}
      {!known ? (
        shops.problem ? null : (
          <Bones rows={3} />
        )
      ) : known.others.length === 0 ? (
        <p className="card-say">{known.real ? "Every real shop has accepted it." : "There is no real shop yet."}</p>
      ) : (
        <>
          <p className="card-say">Not accepted yet. Beside each shop is the version it accepted last.</p>
          <ul ref={list} className="small-list border-t border-rule-faint">
            {(all ? known.others : known.others.slice(0, FIRST)).map((shop) => (
              <li key={shop.id} data-testid="terms-not-accepted" data-shop={shop.id}>
                <Link href={shopPath(shop)} prefetch={false} className="row-name">
                  {shop.name}
                </Link>
                <span className="small-end text-ink-soft">{shop.status === "closed" ? "Suspended" : (shop.cards.termsAccepted ?? "None")}</span>
              </li>
            ))}
          </ul>
          {!all && known.others.length > FIRST ? (
            <button type="button" className="card-more" onClick={() => setAll(true)}>
              Show all {known.others.length.toLocaleString("en-GB")}
            </button>
          ) : null}
        </>
      )}
      <ReadAt at={shops.readAt} busy={shops.busy} onAgain={onAgain} what="the terms and who has accepted them" />
    </Card>
  );
}

/** The text as owners read it: the dashboard shows it as plain text too. On a phone its first lines, until all of it is asked for. */
function TermsText({ text }: { text: string }) {
  const [all, setAll] = useState(false);
  const { ref, isCut } = useIsCut<HTMLDivElement>(text);
  return (
    <Card title="What owners read">
      <div ref={ref} tabIndex={-1} className={all ? "terms-text is-all" : "terms-text"} data-testid="terms-in-force-text">
        {text}
      </div>
      {isCut ? (
        <button
          type="button"
          className="card-more"
          onClick={() => {
            setAll(true);
            // The button goes.
            ref.current?.focus({ preventScroll: true });
          }}
          data-testid="show-all-terms"
        >
          Show all
        </button>
      ) : null}
    </Card>
  );
}
