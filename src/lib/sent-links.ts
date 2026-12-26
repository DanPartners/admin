/*
 * The one-time links that the cloud has just emailed (DAN-227): an invite, or
 * a shop's reset link. Dan does not need them, until somebody says on the phone
 * that the email has not come. So they are not shown, and an invite can still
 * be copied where that person is open, as long as it works. In this tab's
 * memory only: gone when the app is loaded again, and when Dan signs out.
 */

/** `link` is null when only the one it was emailed to has it: a reset link (DAN-294). */
export type SentLink = { link: string | null; at: string };

const HOUR_MS = 60 * 60_000;

/** How long a reset link works: the cloud's own rule. An invite has `INVITE_DAYS`. */
export const RESET_HOURS = 24;

/** Whose link it is. */
export const inviteKey = (email: string) => `invite ${email.toLowerCase()}`;
export const resetKey = (shopId: string) => `reset ${shopId}`;

export function createSentLinks(now: () => Date = () => new Date()) {
  const links = new Map<string, SentLink & { ends: number }>();
  const listeners = new Set<() => void>();
  const tell = () => {
    for (const listener of [...listeners]) listener();
  };
  return {
    /** Null once its time is up. */
    of(key: string): SentLink | null {
      const sent = links.get(key);
      return sent && now().getTime() < sent.ends ? sent : null;
    },
    /** `hours`: how long it works. The newest takes the place of the one before, which no longer does. */
    keep(key: string, link: string | null, hours: number) {
      const at = now();
      links.set(key, { link, at: at.toISOString(), ends: at.getTime() + hours * HOUR_MS });
      tell();
    },
    /** A newer link was made and shown, so this one has stopped working. */
    drop(key: string) {
      if (links.delete(key)) tell();
    },
    forget() {
      links.clear();
      tell();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** The ones of this tab. */
export const sentLinks = createSentLinks();
