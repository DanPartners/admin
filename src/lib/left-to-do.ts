import type { DomainRequest, Shop } from "./api";

/**
 * What is left to do by hand after a shop was removed for good (DAN-227): its
 * Stripe account and its own domains in Vercel. (The cloud ends Dan's access to
 * its Square account itself.) The shop is gone, so nothing else in Dan
 * remembers it. Kept in this browser until Dan closes it.
 */
export type LeftToDo = {
  shop: string;
  at: string;
  stripe: boolean;
  domains: string[];
  /** Ones that were ready to connect: in Vercel only if Dan had added them. */
  maybe?: string[];
};

const KEY = "dan.admin.left-to-do";

/** What was kept, and nothing that is not what this app writes. */
export function parseLeftToDo(raw: string | null): LeftToDo[] {
  try {
    const kept: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(kept) ? kept.filter(isLeft) : [];
  } catch {
    return [];
  }
}

function isLeft(one: unknown): one is LeftToDo {
  const left = one as Partial<LeftToDo> | null;
  return typeof left?.shop === "string" && typeof left.at === "string" && typeof left.stripe === "boolean" && areWords(left.domains) && (left.maybe === undefined || areWords(left.maybe));
}

function areWords(found: unknown): found is string[] {
  return Array.isArray(found) && found.every((one) => typeof one === "string");
}

/** What is known of the other shops: null while it cannot be read. */
type Others = { shops: Pick<Shop, "name" | "domains">[]; requests: Pick<DomainRequest, "domain" | "status" | "shopName">[] } | null;

/** The shop that has a domain now, connected or on its way: it has to stay in Vercel then. */
function takenBy(domain: string, others: Others): string | undefined {
  const isOnItsWay = (one: Pick<DomainRequest, "domain" | "status">) => one.domain === domain && (one.status === "waiting" || one.status === "ready");
  return others?.shops.find((shop) => shop.domains.includes(domain))?.name ?? others?.requests.find(isOnItsWay)?.shopName;
}

/** The lines Dan reads for one shop. */
export function leftWords(left: LeftToDo, others: Others): string[] {
  const unless = others ? "" : ", unless another shop has it now";
  const lines = (domains: string[], words: (domain: string) => string) =>
    domains.map((domain) => {
      const shop = takenBy(domain, others);
      return shop ? `Leave ${domain} in Vercel: ${shop} has it now.` : `${words(domain)}${unless}.`;
    });
  return [
    ...(left.stripe ? ["Its Stripe account is still there. Close it in Stripe if it should go too."] : []),
    ...lines(left.domains, (domain) => `Take ${domain} out of the ordering site's project in Vercel (Settings, Domains)`),
    ...lines(left.maybe ?? [], (domain) => `If you had added ${domain} in Vercel, take it out there too`),
  ];
}

export function readLeftToDo(): LeftToDo[] {
  try {
    return parseLeftToDo(window.localStorage.getItem(KEY));
  } catch {
    // Storage can be switched off.
    return [];
  }
}

export function saveLeftToDo(left: LeftToDo[]) {
  try {
    if (left.length > 0) window.localStorage.setItem(KEY, JSON.stringify(left));
    else window.localStorage.removeItem(KEY);
  } catch {
    // Then it is only in the question that Dan has just read.
  }
}
