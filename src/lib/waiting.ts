import type { Service, Today } from "./api";
import { ago } from "./format";

/**
 * What is waiting for Dan (DAN-226): what Overview opens with, worked out
 * from what the cloud answers. A service that is down comes first, then the
 * domains ready to connect, then the people who asked to join, and last the
 * domains to take out of Vercel, which already stopped working.
 */
export type Waiting = {
  key: string;
  /** How many things this line stands for: people, domains, or the one service. */
  count: number;
  title: string;
  note: string;
  /** Where Dan does it. A service that is down has no page here. */
  action: { label: string; href: string } | null;
};

/** "a", "a and b", "a, b and c"; past three, "a, b, c and 4 more". */
export function listed(names: string[], most = Infinity): string {
  const rest = names.length - most;
  const shown = rest > 0 ? [...names.slice(0, most), `${rest} more`] : names;
  return new Intl.ListFormat("en-GB", { type: "conjunction" }).format(shown);
}

/** Asked to join, with no invite yet and no shop. */
export function wantsInvite(entry: { invitedAt: string | null; shopId: string | null }): boolean {
  return !entry.invitedAt && !entry.shopId;
}

export function waitingFor(today: Today, now: number = Date.now()): Waiting[] {
  const out: Waiting[] = today.overview.services
    .filter((service) => service.state === "down")
    .map((service) => ({ key: `down-${service.name}`, count: 1, title: `${service.name} is down`, note: service.detail, action: null }));

  const domains = (status: string) => today.domainRequests.filter((request) => request.status === status);
  const ready = domains("ready");
  if (ready.length > 0) {
    out.push({
      key: "ready",
      count: ready.length,
      title: ready.length === 1 ? `${ready[0].domain} is ready to connect` : `${ready.length} domains are ready to connect`,
      note: ready.length === 1 ? `For ${ready[0].shopName}. Its DNS points at Dan.` : `${listed(ready.map((request) => request.domain), 3)}. Their DNS points at Dan.`,
      action: { label: "Connect", href: "/domains" },
    });
  }

  const asked = today.waitlist.filter(wantsInvite).sort((a, b) => Date.parse(a.askedAt) - Date.parse(b.askedAt));
  if (asked.length > 0) {
    out.push({
      key: "asked",
      count: asked.length,
      title: asked.length === 1 ? "1 person asked to join" : `${asked.length} people asked to join`,
      note: asked.length === 1 ? `${asked[0].email} asked ${ago(asked[0].askedAt, now)}.` : `The first of them asked ${ago(asked[0].askedAt, now)}.`,
      action: { label: "Invite", href: "/waitlist" },
    });
  }

  const removed = domains("removed");
  if (removed.length > 0) {
    out.push({
      key: "removed",
      count: removed.length,
      title: removed.length === 1 ? `${removed[0].domain} can come out of Vercel` : `${removed.length} domains can come out of Vercel`,
      note: removed.length === 1 ? `The owner of ${removed[0].shopName} removed it.` : `Their owners removed them: ${listed(removed.map((request) => request.domain), 3)}.`,
      action: { label: removed.length === 1 ? "See it" : "See them", href: "/domains" },
    });
  }
  return out;
}

/** Overview's first line. */
export function waitingWords(waiting: Waiting[]): string {
  const count = waiting.reduce((sum, one) => sum + one.count, 0);
  return count === 0 ? "Nothing is waiting for you." : count === 1 ? "1 thing is waiting for you." : `${count} things are waiting for you.`;
}

/** The services in one line, for when none is down: which work, and which are not set up. */
export function servicesLine(services: Service[]): string {
  const named = (state: Service["state"]) => services.filter((service) => service.state === state).map((service) => service.name);
  const [ok, off] = [named("ok"), named("off")];
  return [ok.length > 0 ? `${listed(ok)} ${ok.length === 1 ? "is" : "are"} working.` : "", off.length > 0 ? `Not set up: ${listed(off)}.` : ""].filter(Boolean).join(" ");
}

/** A service's state in words. */
export const SERVICE_WORDS: Record<Service["state"], string> = { ok: "Working", off: "Not set up", down: "Down" };
