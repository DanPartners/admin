import type { Mark } from "@/lib/format";

/** A state in words, with a dot to find it by in a long list. */
export function StateWord({ mark, testId }: { mark: Mark; testId?: string }) {
  return (
    <span className="state" data-tone={mark.tone} data-testid={testId}>
      <span>{mark.text}</span>
    </span>
  );
}
