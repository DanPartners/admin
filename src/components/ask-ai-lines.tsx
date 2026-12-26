"use client";

import { Check, ChevronRight, CircleQuestionMark, X } from "lucide-react";
import Link from "next/link";
import { memo, type ReactNode } from "react";
import type { Card, ToolCall, ToolResult } from "@/lib/ai/chat";
import { inShort, laidOut, OUTCOMES, pathOf, sent, type Fact, type Outcome } from "@/lib/ai/view";
import type { Tone } from "@/lib/format";
import { Pill } from "./ui";

/** Something that Ask AI looked up, in one line. A press shows what it asked and found, and one fold deeper is all of it. */
export const LookupLine = memo(function LookupLine({ call, result }: { call: ToolCall; result: ToolResult }) {
  return (
    <Line icon={result.isError ? <X size={16} className="is-bad" aria-hidden /> : <Check size={16} className="is-ok" aria-hidden />} words={call.title} mark={result.isError ? <Pill tone="bad">Failed</Pill> : null} testId="ask-lookup">
      <Facts name="Asked for" facts={sent(call.args)} />
      {result.isError ? (
        <p>{result.text}</p>
      ) : (
        <>
          <Facts name="Found" facts={inShort(result.text)} />
          <Whole text={result.text} />
        </>
      )}
    </Line>
  );
});

const TONES: Record<Outcome, Tone> = { made: "ok", declined: "none", failed: "bad", unsure: "warn" };

/** A change that Dan has answered, in the words of its card, and what came of it. */
export const ChangeLine = memo(function ChangeLine({ call, card, result, outcome }: { call: ToolCall; card: Card | null; result: ToolResult; outcome: Outcome }) {
  return (
    <Line
      icon={
        outcome === "made" ? (
          <Check size={16} className="is-ok" aria-hidden />
        ) : outcome === "unsure" ? (
          <CircleQuestionMark size={16} aria-hidden />
        ) : (
          <X size={16} className={outcome === "failed" ? "is-bad" : undefined} aria-hidden />
        )
      }
      words={card?.title ?? call.title}
      mark={<Pill tone={TONES[outcome]}>{OUTCOMES[outcome]}</Pill>}
      testId="ask-change"
    >
      {card ? <AboutLines about={card.about} /> : null}
      <Facts name="Sent" facts={sent(call.args)} />
      {/* What the model was told of a no is not for Dan, who said it. */}
      {outcome === "declined" ? <p>Nothing was changed.</p> : outcome === "made" ? <Whole text={result.text} /> : <p>{result.text}</p>}
    </Line>
  );
});

function Line({ icon, words, mark, testId, children }: { icon: ReactNode; words: string; mark: ReactNode; testId: string; children: ReactNode }) {
  return (
    <details className="ask-line" data-testid={testId}>
      <summary>
        {icon}
        <span>{words}</span>
        {mark}
        <ChevronRight size={14} className="ask-line-more" aria-hidden />
      </summary>
      <div className="ask-line-in">{children}</div>
    </details>
  );
}

/** Values, each beside what it is called. Nothing when there are none. */
export function Facts({ name, facts }: { name: string; facts: readonly Fact[] }) {
  if (facts.length === 0) return null;
  return (
    <div>
      <p className="ask-facts-name">{name}</p>
      <dl className="ask-facts">
        {facts.map((fact) => (
          <div key={fact.name}>
            <dt>{fact.name}</dt>
            <dd>{fact.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** The answer as the model had it. */
function Whole({ text }: { text: string }) {
  return (
    <details className="ask-whole">
      <summary>All of the answer</summary>
      <pre tabIndex={0}>{laidOut(text)}</pre>
    </details>
  );
}

/** Whom or what a change is about, from the cloud's own records and never from the model's words. */
export function AboutLines({ about }: { about: Card["about"] }) {
  if (about.length === 0) return null;
  return (
    <ul className="ask-about">
      {about.map((one) => {
        const path = pathOf(one);
        return (
          <li key={`${one.kind}/${one.id}`}>
            {path ? (
              <Link href={path} prefetch={false} className="inline-link">
                {one.name}
              </Link>
            ) : (
              one.name
            )}
            {one.detail ? <span className="meta">{one.detail}</span> : null}
          </li>
        );
      })}
    </ul>
  );
}
