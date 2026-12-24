import type { DemoShop, Shop } from "./api";
import { ORDER_URL } from "./shop";

/*
 * Finding by what Dan types, the same in Search and in the field over a list:
 * capitals, accents, spaces, hyphens and apostrophes do not count, and an
 * ordering link that somebody sent works as it is.
 */

/** A text without what does not count. */
export function plain(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[\s\-‐-―_'’‘`]+/g, "");
}

const ADDRESS = /^(?:https?:\/\/)?([\w-]+(?:\.[\w-]+)+)(?::\d+)?(\/[^?#]*)?(?:[?#].*)?$/i;
/** Dan's own sites under dan.partners: not a shop's address. */
const DANS_OWN = new Set(["order", "online", "admin", "cloud", "www"]);

/**
 * What to look for. A pasted ordering link becomes the shop's address name or
 * its own domain: order.dan.partners/lotus-house, lotus-house.dan.partners,
 * order.kamfung.example/menu. Anything else stays as it was typed.
 */
export function wantedOf(typed: string): string {
  const text = typed.trim();
  const found = text.includes("@") ? null : ADDRESS.exec(text);
  if (!found) return text;
  const host = found[1].toLowerCase();
  const first = found[2]?.split("/").find(Boolean) ?? "";
  if (host === new URL(ORDER_URL).hostname) return decoded(first) || text;
  const own = /^([\w-]+)\.dan\.partners$/.exec(host);
  return own && !DANS_OWN.has(own[1]) ? own[1] : host;
}

function decoded(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

type Text = string | null | undefined;

const wordsIn = (typed: string): string[] => wantedOf(typed).split(/\s+/).map(plain).filter(Boolean);
const holds = (text: Text, word: string): boolean => plain(text ?? "").includes(word);

/** Every word that was typed stands somewhere in these texts. Nothing typed fits everything. */
export function matches(typed: string, texts: Text[]): boolean {
  return wordsIn(typed).every((word) => texts.some((text) => holds(text, word)));
}

/** What made a shop fit, when it was not its name or address name: a row then says it. */
export type ShopMatch = { rank: number; because: string | null };

/**
 * Whether a shop fits what was typed, and how well: 0 when its name or address
 * name begins with it, 1 when it is somewhere in them, 2 when only the owner's
 * email, an own domain or the id fits. Null when nothing does.
 */
export function matchShop(shop: Pick<Shop, "id" | "name" | "addressName"> & Partial<Pick<Shop, "ownerEmail" | "domains">>, typed: string): ShopMatch | null {
  const wanted = plain(wantedOf(typed));
  if (!wanted) return { rank: 0, because: null };
  const names = [shop.name, shop.addressName];
  if (names.some((name) => plain(name ?? "").startsWith(wanted))) return { rank: 0, because: null };
  if (matches(typed, names)) return { rank: 1, because: null };
  const others = [shop.ownerEmail, ...(shop.domains ?? []), shop.id];
  const because = others.find((text) => holds(text, wanted));
  if (because) return { rank: 2, because };
  if (!matches(typed, [...names, ...others])) return null;
  // One word of the name and one of something else, as in "lotus mei": what has the other word is said.
  const word = wordsIn(typed).find((one) => !names.some((name) => holds(name, one))) ?? "";
  return { rank: 2, because: others.find((text) => holds(text, word)) ?? null };
}

/** A demo is found by the same words. It has no owner and no domain. */
export function matchDemo(demo: Pick<DemoShop, "id" | "name" | "addressName">, typed: string): ShopMatch | null {
  return matchShop(demo, typed);
}
