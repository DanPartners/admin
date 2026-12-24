import type { Known } from "@/lib/answers";
import type { WaitingAnswers, WaitingEntry } from "@/lib/api";
import { listed, when } from "@/lib/format";
import { cameOn } from "@/lib/person";
import { Card } from "./card";
import { LoadError } from "./load-error";

/**
 * What its owner wrote on the form, once or more than once, the newest first:
 * what they hoped for is worth knowing while they are on the phone. Only what
 * they answered, always as plain text.
 */
export function ShopSaid({ shopId, waitlist, now }: { shopId: string; waitlist: Known<WaitingEntry[]> & { reload: () => void }; now: number }) {
  const entry = waitlist.data?.find((one) => one.shopId === shopId);
  if (!entry && !waitlist.problem) return null;
  return (
    <Card title="What they said when they asked" after={entry ? <span className="meta">{cameOn(entry, now)}</span> : null} testId="answers">
      {waitlist.problem ? (
        <LoadError busy={waitlist.busy} onRetry={waitlist.reload}>
          What they said could not be read{entry ? " again" : ""}. {waitlist.problem}
        </LoadError>
      ) : null}
      {entry?.answers.length === 0 ? <p className="card-none">They answered none of the questions.</p> : entry?.answers.map((answers) => <Answers key={answers.at} answers={answers} />)}
    </Card>
  );
}

function Answers({ answers }: { answers: WaitingAnswers }) {
  const rows = [
    ["Shop", [answers.shopName, answers.shopType].filter(Boolean).join(", ")],
    ["Till or POS now", answers.pos],
    ["Would like", listed(answers.services)],
    ["Heard of Dan from", answers.heardFrom],
  ].filter(([, said]) => said);
  return (
    <>
      <dl className="lines">
        <div>
          <dt>Written</dt>
          <dd>{when(answers.at)}</dd>
        </div>
        {rows.map(([name, said]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{said}</dd>
          </div>
        ))}
      </dl>
      {answers.message ? <p className="card-note said-words text-ink">{answers.message}</p> : null}
    </>
  );
}
