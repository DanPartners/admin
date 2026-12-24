/*
 * The one-time links that the cloud has just emailed (DAN-227): an invite, or
 * a shop's reset link. Dan does not need them, until somebody says on the phone
 * that the email has not come. So they are not shown, and can still be copied
 * where that person or shop is open. In this tab's memory only: gone when the
 * app is loaded again, and when Dan signs out.
 */

export type SentLink = { link: string; at: string };

/** Whose link it is. */
export const inviteKey = (email: string) => `invite ${email.toLowerCase()}`;
export const resetKey = (shopId: string) => `reset ${shopId}`;

export type SentLinks = ReturnType<typeof createSentLinks>;

export function createSentLinks(now: () => Date = () => new Date()) {
  const links = new Map<string, SentLink>();
  const listeners = new Set<() => void>();
  const tell = () => {
    for (const listener of [...listeners]) listener();
  };
  return {
    of: (key: string): SentLink | null => links.get(key) ?? null,
    /** The newest takes the place of the one before, which no longer works. */
    keep(key: string, link: string) {
      links.set(key, { link, at: now().toISOString() });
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
