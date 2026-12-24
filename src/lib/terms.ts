import type { Activity, Shop, Terms } from "./api";
import { counted, countsAsReal, listed, londonDay } from "./format";

/*
 * Dan's terms for shops (DAN-73): what a version can be called, whether a text
 * is ready, and who has accepted the version in force. The limits are the
 * cloud's own (its `publish_terms`), which counts in bytes.
 */

const VERSION_BYTES = 40;
export const TERMS_BYTES = 200_000;

const bytesOf = (text: string) => new TextEncoder().encode(text).length;

/**
 * The names that an owner may have said yes to already. The cloud compares only
 * the name, and it forgets a version that was withdrawn: a corrected text with
 * the same name would count as accepted by everybody who accepted the first.
 */
export function usedVersions({ activity, shops, inForce }: { activity?: Activity[]; shops?: Pick<Shop, "cards">[]; inForce?: Pick<Terms, "version"> | null }): Set<string> {
  return new Set([
    ...(activity ?? []).filter(({ action }) => action === "published_terms" || action === "withdrew_terms").map(({ detail }) => detail),
    ...(shops ?? []).flatMap(({ cards }) => cards.termsAccepted ?? []),
    ...(inForce ? [inForce.version] : []),
  ]);
}

/** The date a name begins with, else today's, as it is or with -b, -c and so on: the first that was never used. */
export function freeVersion(used: ReadonlySet<string>, wanted: string = "", now: number = Date.now()): string {
  const day = /^\d{4}-\d{2}-\d{2}/.exec(wanted.trim())?.[0] ?? londonDay(now);
  for (let turn = 1; ; turn++) {
    const name = turn === 1 ? day : `${day}-${turn <= 26 ? String.fromCharCode(96 + turn) : turn}`;
    if (!used.has(name)) return name;
  }
}

/** Why a version cannot have this name, or null. */
export function versionProblem(typed: string, used: ReadonlySet<string>): string | null {
  const name = typed.trim();
  if (!name) return "Give the version a name, such as 2026-11-30.";
  if (bytesOf(name) > VERSION_BYTES) return `That name is too long: it can have ${VERSION_BYTES} letters.`;
  if (used.has(name)) return `${name} was used before. An owner who accepted it then would not be asked again.`;
  return null;
}

/** Why a text cannot be published, or null. */
export function textProblem(text: string): string | null {
  if (!text.trim()) return "Open the file, or paste the text.";
  const bytes = bytesOf(text);
  return bytes > TERMS_BYTES ? `The text is too long: ${bytes.toLocaleString("en-GB")} bytes, and ${TERMS_BYTES.toLocaleString("en-GB")} is the most.` : null;
}

/** What stands in square brackets, each once: the places of a draft that somebody still has to fill in. */
export function bracketsIn(text: string): string[] {
  const found = text.match(/\[[^[\]\n]{0,40}\]?/g) ?? [];
  return [...new Set(found.map((one) => (one.endsWith("]") ? one : `${one}…`)))];
}

/** Why a text looks unfinished, in a sentence, or null. Nothing stops Dan from publishing it: a bracket can be meant. */
export function draftWords(text: string): string | null {
  const open = bracketsIn(text);
  if (open.length > 0) return `${listed(open, 3)} still ${open.length === 1 ? "has" : "have"} to be filled in.`;
  return /\bdraft\b/i.test(text.slice(0, 400)) ? "It says draft near its top." : null;
}

/**
 * A text file as it was saved: in UTF-8, or as Word and Notepad do on Windows,
 * where a pound sign would else be lost. Null for what is not a text, such as a
 * Word document or a PDF.
 */
export function textOfFile(bytes: Uint8Array): string | null {
  const read = (as: string) => new TextDecoder(as, { fatal: true }).decode(bytes).replace(/\r\n?/g, "\n");
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return read("utf-16le");
  if (bytes.includes(0) || String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-") return null;
  try {
    return read("utf-8");
  } catch {
    return read("windows-1252");
  }
}

/**
 * Which real shops have accepted this version, and which have not. A suspended
 * shop is one of them, as on Home, and comes last: its owner cannot sign in.
 */
export function acceptanceOf<T extends Pick<Shop, "status" | "test" | "cards">>(shops: T[], version: string): { real: number; accepted: number; others: T[] } {
  const real = shops.filter(countsAsReal);
  const others = real.filter(({ cards }) => cards.termsAccepted !== version);
  return { real: real.length, accepted: real.length - others.length, others: others.sort((a, b) => Number(a.status === "closed") - Number(b.status === "closed")) };
}

/** Whose owners have to accept a new version, to begin a sentence with: the test shops too, and never a demo. Null when there is no shop. */
export function askedWords(shops: Pick<Shop, "status" | "test">[]): string | null {
  const real = shops.filter(countsAsReal).length;
  const test = shops.filter(({ status }) => status !== "demo").length - real;
  if (real + test === 0) return null;
  const all = [real > 0 ? counted(real, "real shop") : "", test > 0 ? counted(test, "test shop") : ""].filter(Boolean);
  return `The ${real + test === 1 ? "owner" : "owners"} of ${listed(all)}`;
}
