/**
 * What is left to do by hand after a shop was removed for good (DAN-227): its
 * Stripe account and its own domains in Vercel. (The cloud ends Dan's access to
 * its Square account itself.) The shop is gone, so nothing else in Dan
 * remembers it. Kept in this browser until Dan closes it.
 */
export type LeftToDo = { shop: string; at: string; stripe: boolean; domains: string[] };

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
  return typeof left?.shop === "string" && typeof left.at === "string" && typeof left.stripe === "boolean" && Array.isArray(left.domains) && left.domains.every((domain) => typeof domain === "string");
}

/** The lines Dan reads for one shop. */
export function leftWords(left: LeftToDo): string[] {
  return [
    left.stripe ? "Its Stripe account is still there. Close it in Stripe if it should go too." : "",
    ...left.domains.map((domain) => `Take ${domain} out of the ordering site's project in Vercel (Settings, Domains).`),
  ].filter(Boolean);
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
