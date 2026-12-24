import type { Known } from "@/lib/answers";

/** What an answer says: undefined while it is being read, and null when it could not be. */
export function knownOf<T, R>(answer: Known<T>, say: (data: T) => R): R | null | undefined {
  if (answer.data !== undefined) return say(answer.data);
  return answer.problem ? null : undefined;
}

/** A number: a grey bar until it is read, and a dash when it could not be. Never a 0 that nobody counted. */
export function Figure({ value }: { value: string | number | null | undefined }) {
  if (value === undefined) return <span className="bone" aria-hidden />;
  if (value === null) {
    return (
      <>
        <span aria-hidden>-</span>
        <span className="sr-only">not read</span>
      </>
    );
  }
  return typeof value === "number" ? value.toLocaleString("en-GB") : value;
}
