/**
 * Dan's admin API on the cloud (DAN-46): one GraphQL endpoint at
 * NEXT_PUBLIC_DAN_CLOUD_URL/graphql. Every call but signInAdmin carries the
 * admin's token; the cloud checks every rule.
 */
import { USAGE, type Usage } from "./usage";

export const API_URL = (process.env.NEXT_PUBLIC_DAN_CLOUD_URL ?? "http://localhost:2290").replace(/\/+$/, "");

export class AdminError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

type Answer<T> = { data?: T | null; errors?: { message: string; extensions?: { code?: string } }[] };

/** The first error of an answer, as an AdminError, or the data. */
export function unwrap<T>(answer: Answer<T> | null): T {
  const first = answer?.errors?.[0];
  if (first) throw new AdminError(first.extensions?.code ?? "error", first.message);
  if (!answer?.data) throw new AdminError("bad_answer", "The Dan cloud answered in a way the admin app could not read.");
  return answer.data;
}

export async function gql<T>(query: string, variables: Record<string, unknown> = {}, token?: string | null, fetchImpl: typeof fetch = fetch): Promise<T> {
  let response: Response;
  try {
    response = await fetchImpl(`${API_URL}/graphql`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ query, variables }),
      cache: "no-store",
      credentials: "omit",
    });
  } catch {
    throw new AdminError("unreachable", "The Dan cloud could not be reached.");
  }
  const answer = (await response.json().catch(() => null)) as Answer<T> | null;
  return unwrap(answer);
}

// ---------------------------------------------------------------- types

export type Service = { name: string; state: "ok" | "off" | "down"; detail: string };
export type Overview = {
  services: Service[];
  counts: { shops: number; openShops: number; waitingToJoin: number };
};
export type Deal = { percentBp: number; fixedPence: number; capPence: number; freeCardOrders: number; offerOrdersPerMonth: number; offerMonths: number };
export type Shop = {
  id: string;
  name: string;
  addressName: string | null;
  status: "open" | "closed" | "demo";
  ownerEmail: string | null;
  createdAt: string;
  domains: string[];
  ordersToday: number;
  /** Orders and sales for today, 7 and 30 days, split three ways (DAN-60). */
  usage: Usage;
  /** The shop's own Uber Direct account is connected (DAN-61). Asked for on one shop's page only. */
  uberConnected?: boolean;
  /** The owner has the shop open, taking online and table orders (DAN-88). Read on one shop's page only; null when unknown. */
  takingOrders?: boolean | null;
  cards: {
    stripeConnected: boolean;
    stripeReady: boolean;
    /** Where the shop takes its cards (DAN-98): `square`, on its own Square account, or `none`, through Stripe. */
    till: string;
    squareConnected: boolean;
    squareReady: boolean;
    termsAccepted: string | null;
    acceptedDeal: Deal | null;
    ownDeal: Deal | null;
  };
  /** Dan Basic or Dan Pro (DAN-109). Pro unlocks every Pro feature. */
  plan: Plan;
  /** A test shop Dan made from a demo (DAN-160): a real shop, left out of the counts and the platform's figures. */
  test?: boolean;
};
export type Plan = "BASIC" | "PRO";
export type Order = { number: number; createdAt: string; status: string; source: string; fulfilment: string; totalPence: number; payment: string };
/** What someone said about their shop as they asked to join (DAN-238), as they wrote it. What they left out is empty. */
export type WaitingAnswers = { at: string; shopType: string; shopName: string; pos: string; services: string[]; heardFrom: string; message: string };
/** `answers` is newest first, and empty when they left an email alone. */
export type WaitingEntry = { email: string; askedAt: string; invitedAt: string | null; shopId: string | null; answers: WaitingAnswers[] };
export type Terms = { version: string; publishedAt: string; text: string };
export type Activity = { at: string; email: string; action: string; shop: string | null; detail: string };
export type Session = { token: string; email: string; endsAt: string };
/** A demo shop (DAN-105): anyone can order from it and open its dashboard as a visitor. Its orders go after two hours. */
export type DemoShop = Pick<Shop, "id" | "name" | "addressName" | "ordersToday" | "createdAt"> & {
  /** Its own <address>.dan.partners is switched on (DAN-119, DAN-121). A demo keeps it whatever its plan; Dan switches it here. */
  subdomain: boolean;
  /** https://<address>.dan.partners. */
  subdomainAddress: string;
};
/** A new demo shop, copied from one of the demos (`from`, its id or address name). The cloud checks the address name like any shop's. */
export type NewDemoShop = { addressName: string; name: string; nameZh: string; from: string };
/** A new test shop (DAN-160): made from a demo (`from`), which gives it its kind of shop, on a plan, for an owner email no shop has. */
export type NewTestShop = NewDemoShop & { plan: Plan; ownerEmail: string };
/**
 * An AI key for Dan's admin MCP (DAN-116), never the key itself: the cloud
 * keeps only its hash. `hint` is its last 4 characters. Revoked keys stay listed.
 */
export type AiKey = {
  id: string;
  name: string;
  hint: string;
  madeBy: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  revokedBy: string | null;
};

/**
 * One of a shop's own domains being connected or removed (DAN-52 part B,
 * DAN-123). The owner adds it in Settings, Domain; the cloud checks its DNS
 * every five minutes. `ready`: the record points at Dan, so add it in the
 * ordering site's Vercel project, then approve. `removed`: the owner took it
 * away, so take it out of Vercel, then mark it done.
 */
export type DomainRequest = {
  shop: string;
  shopName: string;
  addressName: string | null;
  /** basic or pro. Only a shop on Pro can have its own domain. */
  plan: string;
  domain: string;
  status: DomainStatus;
  /** CNAME for a subdomain, A for a root domain. */
  recordType: string;
  /** The record's name at the owner's DNS company: "order", or "@" for the root. */
  recordName: string;
  recordValue: string;
  /** The DNS company, when the cloud knows it from the nameservers. */
  provider: string | null;
  nameserver: string | null;
  /** What the last check found when not right: not_registered, no_record, elsewhere (see foundValue) or unreachable. */
  found: string | null;
  foundValue: string | null;
  checkedAt: string | null;
  requestedAt: string;
  /** Dan's reason, on a refused domain. */
  reason: string | null;
  removedAt: string | null;
};
export type DomainStatus = "waiting" | "ready" | "refused" | "removed";

const DEAL = "percentBp fixedPence capPence freeCardOrders offerOrdersPerMonth offerMonths";
export const SHOP = `id name addressName status ownerEmail createdAt domains ordersToday ${USAGE}
  cards { stripeConnected stripeReady till squareConnected squareReady termsAccepted acceptedDeal { ${DEAL} } ownDeal { ${DEAL} } } plan test`;

// ---------------------------------------------------------------- calls

export const signInAdmin = (googleIdToken: string) =>
  gql<{ signInAdmin: Session }>("mutation($t: String!) { signInAdmin(googleIdToken: $t) { token email endsAt } }", { t: googleIdToken }).then((d) => d.signInAdmin);

export const signOut = (token: string) => gql<{ signOut: boolean }>("mutation { signOut }", {}, token).catch(() => undefined);

/** Who is signed in, and when the sign-in ends: 30 days after its last use, which this call is (DAN-124). */
export const getMe = (token: string) => gql<{ me: { email: string; endsAt: string | null } }>("{ me { email endsAt } }", {}, token).then((d) => d.me);

/** Ends every admin sign-in for this email, on every device, this one included (DAN-124). How many ended. */
export const signOutEverywhere = (token: string) => gql<{ signOutEverywhere: number }>("mutation { signOutEverywhere }", {}, token).then((d) => d.signOutEverywhere);

/** What Overview opens with (DAN-226), in one question: the services and the counts, who asked to join, and the owners' own domains. */
export type Today = {
  overview: Overview;
  waitlist: Pick<WaitingEntry, "email" | "askedAt" | "invitedAt" | "shopId">[];
  domainRequests: Pick<DomainRequest, "domain" | "shopName" | "status">[];
};
export const getToday = (token: string) =>
  gql<Today>(
    "{ overview { services { name state detail } counts { shops openShops waitingToJoin } } waitlist { email askedAt invitedAt shopId } domainRequests { domain shopName status } }",
    {},
    token,
  );

export const getShops = (token: string) => gql<{ shops: Shop[] }>(`{ shops { ${SHOP} } }`, {}, token).then((d) => d.shops);

export const getShop = (token: string, id: string) =>
  gql<{ shop: Shop; recentOrders: Order[] }>(
    `query($id: String!) { shop(id: $id) { ${SHOP} uberConnected takingOrders } recentOrders(shop: $id, limit: 20) { number createdAt status source fulfilment totalPence payment } }`,
    { id },
    token,
  );

const DEMO_SHOP = "id name addressName ordersToday createdAt subdomain subdomainAddress";

/** The demo shops, by address name (DAN-105). The shop list leaves them out. */
export const getDemoShops = (token: string) => gql<{ demoShops: DemoShop[] }>(`{ demoShops { ${DEMO_SHOP} } }`, {}, token).then((d) => d.demoShops);

export const getWaitlist = (token: string) =>
  gql<{ waitlist: WaitingEntry[] }>(
    "{ waitlist { email askedAt invitedAt shopId answers { at shopType shopName pos services heardFrom message } } }",
    {},
    token,
  ).then((d) => d.waitlist);

export const getTerms = (token: string) => gql<{ terms: Terms | null }>("{ terms { version publishedAt text } }", {}, token).then((d) => d.terms);

export const getActivity = (token: string) =>
  gql<{ activity: Activity[] }>("{ activity(limit: 200) { at email action shop detail } }", {}, token).then((d) => d.activity);

/**
 * How the cloud emailed an invite or reset link (DAN-59).
 * Assumed shape, until the cloud names it: `emailDelivery { status message }`
 * on `LinkResult`. `status` is `sent`, `failed` or `not_configured`.
 * `email` stays the address. Absent on a cloud that does not report it.
 */
export type EmailDelivery = { status: string; message?: string | null };
export type LinkResult = { link: string; email: string; emailDelivery?: EmailDelivery | null };

/** An unknown `emailDelivery` field is refused before a link is made, so asking again without it does not issue a second token. */
function cloudHasNoEmailDelivery(error: unknown): boolean {
  return error instanceof AdminError && /emailDelivery/i.test(error.message) && /unknown field|cannot query field|is not defined/i.test(error.message);
}

const LINK_WITH_DELIVERY = "link email emailDelivery { status message }";
const LINK_ONLY = "link email";

async function linkResult<T>(ask: (fields: string) => Promise<T>): Promise<T> {
  try {
    return await ask(LINK_WITH_DELIVERY);
  } catch (error) {
    if (!cloudHasNoEmailDelivery(error)) throw error;
    return ask(LINK_ONLY);
  }
}

export const invite = (token: string, email: string) =>
  linkResult((fields) => gql<{ invite: LinkResult }>(`mutation($e: String!) { invite(email: $e) { ${fields} } }`, { e: email }, token).then((d) => d.invite));
export const resetLink = (token: string, shop: string) =>
  linkResult((fields) => gql<{ resetLink: LinkResult }>(`mutation($s: String!) { resetLink(shop: $s) { ${fields} } }`, { s: shop }, token).then((d) => d.resetLink));
export const setDeal = (token: string, shop: string, deal: Deal) =>
  gql<{ setDeal: Deal }>(`mutation($s: String!, $d: DealInput!) { setDeal(shop: $s, deal: $d) { ${DEAL} } }`, { s: shop, d: deal }, token).then((d) => d.setDeal);
/** Puts a shop on Dan Basic or Dan Pro (DAN-109). Dan sets it by hand until Pro has a price. */
export const setPlan = (token: string, shop: string, plan: Plan) =>
  gql<{ setPlan: { plan: Plan } }>("mutation($s: String!, $p: Plan!) { setPlan(shop: $s, plan: $p) { plan } }", { s: shop, p: plan }, token).then((d) => d.setPlan.plan);
/** A one-time link that opens the shop's dashboard as its owner, for support (DAN-62). */
export const openSupport = (token: string, shop: string) =>
  gql<{ openSupport: { link: string; linkMinutes: number; sessionMinutes: number } }>("mutation($s: String!) { openSupport(shop: $s) { link linkMinutes sessionMinutes } }", { s: shop }, token).then(
    (d) => d.openSupport,
  );
/** Forgets the shop's Stripe account in Dan, so the owner connects again (DAN-61). */
export const resetStripe = (token: string, shop: string) => gql<{ resetStripe: boolean }>("mutation($s: String!) { resetStripe(shop: $s) }", { s: shop }, token);
/** Ends Dan's access to the shop's Square account and forgets it, so the owner connects again (DAN-243). */
export const resetSquare = (token: string, shop: string) => gql<{ resetSquare: boolean }>("mutation($s: String!) { resetSquare(shop: $s) }", { s: shop }, token);
/** Forgets the shop's Uber Direct keys and switches courier delivery off (DAN-61). */
export const resetUber = (token: string, shop: string) => gql<{ resetUber: boolean }>("mutation($s: String!) { resetUber(shop: $s) }", { s: shop }, token);
export const closeShop = (token: string, shop: string) => gql<{ closeShop: boolean }>("mutation($s: String!) { closeShop(shop: $s) }", { s: shop }, token);
export const reopenShop = (token: string, shop: string) => gql<{ reopenShop: boolean }>("mutation($s: String!) { reopenShop(shop: $s) }", { s: shop }, token);
/** A menu draft Dan saved in a shop (DAN-144). */
export type MenuDraft = { shop: string; id: string; items: number; pricesMissing: number; toCheck: number; summary: string };
/** The largest menu CSV the cloud takes. */
export const MAX_MENU_CSV_BYTES = 1_000_000;
/**
 * Saves a CSV in Dan's menu columns as a draft in a shop (DAN-144). The owner
 * checks and publishes it on the dashboard's Menu page; nothing reaches
 * customers until they do. The cloud refuses a suspended shop.
 */
export const draftShopMenuCsv = (token: string, shop: string, csv: string, sourceName: string) =>
  gql<{ draftShopMenuCsv: MenuDraft }>(
    "mutation($s: String!, $c: String!, $n: String) { draftShopMenuCsv(shop: $s, csv: $c, sourceName: $n) { shop id items pricesMissing toCheck summary } }",
    { s: shop, c: csv, n: sourceName },
    token,
  ).then((d) => d.draftShopMenuCsv);
/** Copies a demo to a new address: its menu, settings, logo and photos, and no orders (DAN-105). */
export const createDemoShop = (token: string, input: NewDemoShop) =>
  gql<{ createDemoShop: DemoShop }>(`mutation($i: NewDemoShopInput!) { createDemoShop(input: $i) { ${DEMO_SHOP} } }`, { i: input }, token).then((d) => d.createDemoShop);
/** Deletes a demo shop for good: its orders, menu, settings, photos and record (DAN-105). The cloud refuses any shop that is not a demo. */
export const removeDemoShop = (token: string, shop: string) => gql<{ removeDemoShop: boolean }>("mutation($s: String!) { removeDemoShop(shop: $s) }", { s: shop }, token);
/**
 * Makes a test shop from a demo (DAN-160): its menu, photos, kind of shop and
 * settings, and a restaurant's tables with QR codes, on Basic or Pro. Its
 * owner is emailed a link to choose a password, answered here too.
 */
export const makeTestShop = (token: string, input: NewTestShop) =>
  gql<{ makeTestShop: { shop: Pick<Shop, "id" | "name" | "addressName" | "test" | "plan">; passwordLink: LinkResult } }>(
    `mutation($i: TestShopInput!) { makeTestShop(input: $i) { shop { id name addressName test plan } passwordLink { ${LINK_WITH_DELIVERY} } } }`,
    { i: input },
    token,
  ).then((d) => d.makeTestShop);
/**
 * Removes a real or test shop for good (DAN-160), once Dan typed its address
 * name: its record, database, photos, unused links and AI sign-ins. Its terms
 * acceptances stay. It cannot be undone. The cloud refuses a demo.
 */
export const removeShop = (token: string, shop: string, confirmAddressName: string) =>
  gql<{ removeShop: boolean }>("mutation($s: String!, $c: String!) { removeShop(shop: $s, confirmAddressName: $c) }", { s: shop, c: confirmAddressName }, token).then((d) => d.removeShop);
/** Switches a demo's own <address>.dan.partners on or off (DAN-121). Its main address stays; switched off while main, links go back to order.dan.partners. The cloud refuses a shop that is not a demo. */
export const setDemoSubdomain = (token: string, shop: string, on: boolean) =>
  gql<{ setDemoSubdomain: DemoShop }>(`mutation($s: String!, $on: Boolean!) { setDemoSubdomain(shop: $s, on: $on) { ${DEMO_SHOP} } }`, { s: shop, on }, token).then((d) => d.setDemoSubdomain);
/** Makes the built-in demos (Takoyaki Party, Pearl Party, Mill Lane Café, The Oak Room, Elm & Co) again where they are missing (DAN-116). Answers the ones it made. */
export const remakeBuiltInDemos = (token: string) =>
  gql<{ remakeBuiltInDemos: DemoShop[] }>(`mutation { remakeBuiltInDemos { ${DEMO_SHOP} } }`, {}, token).then((d) => d.remakeBuiltInDemos);

const DOMAIN_REQUEST = "shop shopName addressName plan domain status recordType recordName recordValue provider nameserver found foundValue checkedAt requestedAt reason removedAt";

/** Every own domain being connected or removed, ready ones first, then removed, waiting and refused (DAN-123). */
export const getDomainRequests = (token: string) => gql<{ domainRequests: DomainRequest[] }>(`{ domainRequests { ${DOMAIN_REQUEST} } }`, {}, token).then((d) => d.domainRequests);
/** Connects an own domain once it is in Vercel: it works at once. The cloud refuses one the shop's plan does not allow. Answers the shop's domains. */
export const approveDomain = (token: string, shop: string, domain: string) =>
  gql<{ approveDomain: { domains: string[] } }>("mutation($s: String!, $d: String!) { approveDomain(shop: $s, domain: $d) { domains } }", { s: shop, d: domain }, token).then((d) => d.approveDomain.domains);
/** Refuses an own domain with a reason the owner reads, 1 to 300 characters. */
export const refuseDomain = (token: string, shop: string, domain: string, reason: string) =>
  gql<{ refuseDomain: DomainRequest }>(`mutation($s: String!, $d: String!, $r: String!) { refuseDomain(shop: $s, domain: $d, reason: $r) { ${DOMAIN_REQUEST} } }`, { s: shop, d: domain, r: reason }, token).then(
    (d) => d.refuseDomain,
  );
/** A removed domain is out of Vercel: it leaves the list. */
export const clearRemovedDomain = (token: string, shop: string, domain: string) =>
  gql<{ clearRemovedDomain: boolean }>("mutation($s: String!, $d: String!) { clearRemovedDomain(shop: $s, domain: $d) }", { s: shop, d: domain }, token).then((d) => d.clearRemovedDomain);

const AI_KEY = "id name hint madeBy createdAt lastUsedAt revokedAt revokedBy";

/** Every AI key, newest first, revoked ones too (DAN-116). */
export const getAiKeys = (token: string) => gql<{ aiKeys: AiKey[] }>(`{ aiKeys { ${AI_KEY} } }`, {}, token).then((d) => d.aiKeys);
/** A new AI key. `key` is in this answer only: the cloud keeps its hash. */
export const makeAiKey = (token: string, name: string) =>
  gql<{ makeAiKey: { key: string; aiKey: AiKey } }>(`mutation($n: String!) { makeAiKey(name: $n) { key aiKey { ${AI_KEY} } } }`, { n: name }, token).then((d) => d.makeAiKey);
/** Stops an AI key for good: its next request is refused. */
export const revokeAiKey = (token: string, id: string) =>
  gql<{ revokeAiKey: AiKey }>(`mutation($id: String!) { revokeAiKey(id: $id) { ${AI_KEY} } }`, { id }, token).then((d) => d.revokeAiKey);

/** Where an AI assistant reaches Dan's admin MCP, with a key in the `X-Dan-Admin-Key` header (DAN-116). */
export const MCP_URL = `${API_URL}/mcp`;

/** Takes a published version of the terms down (DAN-73). Answers the version in force afterwards, or null. */
export const withdrawTerms = (token: string, version: string) =>
  gql<{ withdrawTerms: Pick<Terms, "version"> | null }>("mutation($v: String!) { withdrawTerms(version: $v) { version } }", { v: version }, token).then((d) => d.withdrawTerms);
export const publishTerms = (token: string, version: string, text: string) =>
  gql<{ publishTerms: Terms }>("mutation($v: String!, $t: String!) { publishTerms(version: $v, text: $t) { version publishedAt text } }", { v: version, t: text }, token).then((d) => d.publishTerms);
