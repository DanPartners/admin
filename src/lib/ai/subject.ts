/*
 * What is open beside the chat (DAN-281). Only what it is and its id go along
 * with a question: the app's own server writes the words round it, and the
 * assistant looks up the rest. So nobody's name is ever read as an instruction.
 */

export type SubjectKind = "shop" | "person" | "domain";
export type Subject = { kind: SubjectKind; id: string };
/** For this screen only: what it is called, and whether it is a demo, which has no owner. */
export type NamedSubject = Subject & { name: string; isDemo?: boolean };

const IDS: Record<SubjectKind, RegExp> = {
  shop: /^[\w-]{1,64}$/,
  // The code in the address of their page, never their email.
  person: /^[0-9a-z]{1,16}$/,
  // Its shop's id, and the domain.
  domain: /^[\w-]{1,64}\/[0-9a-z.-]{1,253}$/,
};

export function isSubject(value: unknown): value is Subject {
  const { kind, id } = (value ?? {}) as Partial<Subject>;
  return typeof id === "string" && typeof kind === "string" && Object.hasOwn(IDS, kind) && IDS[kind].test(id);
}

export const domainSubject = (shop: string, domain: string): Subject => ({ kind: "domain", id: `${shop}/${domain}` });

/** The shop and the domain in a domain's id. */
export function shopAndDomain(id: string): { shop: string; domain: string } {
  const at = id.indexOf("/");
  return { shop: id.slice(0, at), domain: id.slice(at + 1) };
}

export const isSame = (one: Subject | null, other: Subject | null): boolean => one?.kind === other?.kind && one?.id === other?.id;
