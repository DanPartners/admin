/**
 * Something that Ask AI could not do, in words for Dan (DAN-281), and the
 * status its route answers with. The words never hold a key, a sign-in or the
 * server's secret.
 */
export class AiError extends Error {
  override name = "AiError";

  constructor(
    message: string,
    readonly status: number,
    /** The cloud's own code, where it has one: `unauthorized` ends the sign-in on the screen. */
    readonly code: string | null = null,
  ) {
    super(message);
  }
}
