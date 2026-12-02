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
  counts: { shops: number; openShops: number; shopServersOn: number; paymentsFailed: number; waitingToJoin: number };
};
export type Deal = { percentBp: number; fixedPence: number; capPence: number; freeCardOrders: number; offerOrdersPerMonth: number; offerMonths: number };
export type Shop = {
  id: string;
  name: string;
  addressName: string | null;
  status: "open" | "closed" | "demo";
  home: "cloud" | "shop_machine" | "demo";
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
  cards: { stripeConnected: boolean; stripeReady: boolean; termsAccepted: string | null; acceptedDeal: Deal | null; ownDeal: Deal | null };
  shopServer: {
    state: "none" | "on" | "withdrawn" | "own_machine";
    activatedAt: string | null;
    withoutPayment: boolean;
    machineSeenAt: string | null;
    /** The shop server version the machine last said it runs (DAN-49). */
    machineVersion: string | null;
    /** The newest shop server version: the one the cloud was built with. */
    latestVersion: string;
    updateAvailable: boolean;
    /** Older than the cloud syncs with: nothing syncs until it is updated. */
    updateRequired: boolean;
    purchase: "none" | "checkout" | "paid" | "payment_failed" | "cancelling" | "ended";
    purchaseEndsAt: string | null;
  };
};
export type Order = { number: number; createdAt: string; status: string; source: string; fulfilment: string; totalPence: number; payment: string };
export type WaitingEntry = { email: string; askedAt: string; invitedAt: string | null; shopId: string | null };
export type Terms = { version: string; publishedAt: string; text: string };
export type Activity = { at: string; email: string; action: string; shop: string | null; detail: string };
export type Session = { token: string; email: string; endsAt: string };

const DEAL = "percentBp fixedPence capPence freeCardOrders offerOrdersPerMonth offerMonths";
export const SHOP = `id name addressName status home ownerEmail createdAt domains ordersToday ${USAGE}
  cards { stripeConnected stripeReady termsAccepted acceptedDeal { ${DEAL} } ownDeal { ${DEAL} } }
  shopServer { state activatedAt withoutPayment machineSeenAt machineVersion latestVersion updateAvailable updateRequired purchase purchaseEndsAt }`;

// ---------------------------------------------------------------- calls

export const signInAdmin = (googleIdToken: string) =>
  gql<{ signInAdmin: Session }>("mutation($t: String!) { signInAdmin(googleIdToken: $t) { token email endsAt } }", { t: googleIdToken }).then((d) => d.signInAdmin);

export const signOut = (token: string) => gql<{ signOut: boolean }>("mutation { signOut }", {}, token).catch(() => undefined);

export const getOverview = (token: string) =>
  gql<{ overview: Overview }>("{ overview { services { name state detail } counts { shops openShops shopServersOn paymentsFailed waitingToJoin } } }", {}, token).then((d) => d.overview);

export const getShops = (token: string) => gql<{ shops: Shop[] }>(`{ shops { ${SHOP} } }`, {}, token).then((d) => d.shops);

export const getShop = (token: string, id: string) =>
  gql<{ shop: Shop; recentOrders: Order[] }>(
    `query($id: String!) { shop(id: $id) { ${SHOP} uberConnected takingOrders } recentOrders(shop: $id, limit: 20) { number createdAt status source fulfilment totalPence payment } }`,
    { id },
    token,
  );

export const getWaitlist = (token: string) =>
  gql<{ waitlist: WaitingEntry[] }>("{ waitlist { email askedAt invitedAt shopId } }", {}, token).then((d) => d.waitlist);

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
export type KeyResult = { key: string | null; message: string };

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
export const activate = (token: string, shop: string, withoutPayment: boolean) =>
  gql<{ activateShopServer: KeyResult }>("mutation($s: String!, $w: Boolean!) { activateShopServer(shop: $s, withoutPayment: $w) { key message } }", { s: shop, w: withoutPayment }, token).then(
    (d) => d.activateShopServer,
  );
export const deactivate = (token: string, shop: string) =>
  gql<{ deactivateShopServer: boolean }>("mutation($s: String!) { deactivateShopServer(shop: $s) }", { s: shop }, token);
export const rotateKey = (token: string, shop: string) =>
  gql<{ rotateKey: KeyResult }>("mutation($s: String!) { rotateKey(shop: $s) { key message } }", { s: shop }, token).then((d) => d.rotateKey);
export const setDeal = (token: string, shop: string, deal: Deal) =>
  gql<{ setDeal: Deal }>(`mutation($s: String!, $d: DealInput!) { setDeal(shop: $s, deal: $d) { ${DEAL} } }`, { s: shop, d: deal }, token).then((d) => d.setDeal);
/** A one-time link that opens the shop's dashboard as its owner, for support (DAN-62). */
export const openSupport = (token: string, shop: string) =>
  gql<{ openSupport: { link: string; linkMinutes: number; sessionMinutes: number } }>("mutation($s: String!) { openSupport(shop: $s) { link linkMinutes sessionMinutes } }", { s: shop }, token).then(
    (d) => d.openSupport,
  );
/** Forgets the shop's Stripe account in Dan, so the owner connects again (DAN-61). */
export const resetStripe = (token: string, shop: string) => gql<{ resetStripe: boolean }>("mutation($s: String!) { resetStripe(shop: $s) }", { s: shop }, token);
/** Forgets the shop's Uber Direct keys and switches courier delivery off (DAN-61). */
export const resetUber = (token: string, shop: string) => gql<{ resetUber: boolean }>("mutation($s: String!) { resetUber(shop: $s) }", { s: shop }, token);
export const closeShop = (token: string, shop: string) => gql<{ closeShop: boolean }>("mutation($s: String!) { closeShop(shop: $s) }", { s: shop }, token);
export const reopenShop = (token: string, shop: string) => gql<{ reopenShop: boolean }>("mutation($s: String!) { reopenShop(shop: $s) }", { s: shop }, token);
/** Takes a published version of the terms down (DAN-73). Answers the version in force afterwards, or null. */
export const withdrawTerms = (token: string, version: string) =>
  gql<{ withdrawTerms: Pick<Terms, "version"> | null }>("mutation($v: String!) { withdrawTerms(version: $v) { version } }", { v: version }, token).then((d) => d.withdrawTerms);
export const publishTerms = (token: string, version: string, text: string) =>
  gql<{ publishTerms: Terms }>("mutation($v: String!, $t: String!) { publishTerms(version: $v, text: $t) { version publishedAt text } }", { v: version, t: text }, token).then((d) => d.publishTerms);
