import { ExternalLink } from "lucide-react";
import Link from "next/link";
import type { ReactNode, Ref } from "react";
import type { ReadyQuestion } from "@/lib/ai/questions";
import type { CanOrder } from "@/lib/can-order";
import { AskAiQuestion } from "./ask-ai-question";
import { Breaks } from "./breaks";
import { buttonClass } from "./button-style";
import { Card } from "./card";
import { ReadAt } from "./read-at";
import { Button } from "./ui";

/**
 * Can customers order? One answer with its reason and what to tell the owner,
 * and under it whatever else is not as it should be. It is read out when it
 * changes, as when the owner opens the shop while Dan is on the phone.
 */
export function ShopAnswer({
  ref,
  answer,
  page,
  question,
  onRestore,
  at,
  busy,
  onAgain,
}: {
  ref: Ref<HTMLElement>;
  answer: CanOrder;
  /** Where its customers order. */
  page: string | null;
  /** For Ask AI. Undefined until the shop is read. */
  question: ReadyQuestion | undefined;
  onRestore: () => void;
  at: number | null;
  busy: boolean;
  onAgain: () => void;
}) {
  const { answer: kind, tone, words, tell, lines } = answer;
  // For the owner's ears, or only for Dan's.
  const toTheOwner = kind === "closed" || kind === "suspended" || kind === "not_ready";
  return (
    <Card title="Can customers order?" beside={question ? <AskAiQuestion question={question} size="sm" /> : null} ref={ref} testId="can-order">
      <ul className="in-the-way">
        <Line tone={tone} what={words} tell={tell} isSaid={toTheOwner} isAnswer={kind}>
          {kind === "suspended" ? (
            <Button variant="accent" onClick={onRestore} data-testid="reopen-shop">
              Restore shop
            </Button>
          ) : kind === "unknown" || kind === "partly" ? (
            <Button aria-disabled={busy || undefined} onClick={() => !busy && onAgain()} data-testid="answer-again">
              {busy ? "Trying again…" : "Try again"}
            </Button>
          ) : kind === "clear" && page ? (
            <a className={buttonClass()} href={page} target="_blank" rel="noopener noreferrer" data-testid="see-ordering">
              See the ordering page
              <ExternalLink size={16} aria-hidden />
            </a>
          ) : null}
        </Line>
        {lines.map((line) => (
          <Line key={line.key} tone="warn" what={line.what} tell={line.tell} isSaid testId={`in-the-way-${line.key}`}>
            {line.go ? (
              <Link className={buttonClass("neutral", "sm")} href={line.go.href} prefetch={false}>
                {line.go.label}
              </Link>
            ) : null}
          </Line>
        ))}
      </ul>
      <ReadAt at={at} busy={busy} onAgain={onAgain} what="whether customers can order" />
    </Card>
  );
}

function Line({
  tone,
  what,
  tell,
  isSaid,
  isAnswer,
  testId,
  children,
}: {
  tone: CanOrder["tone"];
  what: string;
  tell: string | null;
  /** In words to say to the owner. */
  isSaid: boolean;
  isAnswer?: CanOrder["answer"];
  testId?: string;
  /** One button at the most. */
  children: ReactNode;
}) {
  return (
    <li data-tone={tone} data-answer={isAnswer} data-testid={testId ?? "answer"}>
      <strong role={isAnswer && "status"}>
        <Breaks text={what} />
      </strong>
      {tell ? (
        <p className={isSaid ? "is-said" : undefined}>
          <Breaks text={tell} />
        </p>
      ) : null}
      {children ? <div className="in-the-way-do">{children}</div> : null}
    </li>
  );
}
