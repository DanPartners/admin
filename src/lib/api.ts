/**
 * Dan's admin API on the cloud (DAN-46): one GraphQL endpoint at
 * NEXT_PUBLIC_DAN_CLOUD_URL/graphql. Every call but signInAdmin carries the
 * admin's token; the cloud checks every rule. The pages ask through
 * src/lib/questions.ts, so that an answer is kept once for the whole app.
 */
import type { KeyProvider } from "./ai/providers";
import { USAGE, type Usage } from "./usage";

export const API_URL = (process.env.NEXT_PUBLIC_DAN_CLOUD_URL ?? "http://localhost:2290").replace(/\/+$/, "");

export class AdminError extends Error {
  constructor(
    readonly code: string,
    message: string,
    /** The cloud's codes for why, where it gives any: a shop whose records are still needed (`records_needed`). */
    readonly reasons: string[] = [],
  ) {
    super(message);
  }
}

type Answer<T> = { data?: T | null; errors?: { message: string; extensions?: { code?: string; reasons?: string[] } }[] };

/** The first error of an answer, as an AdminError, or the data. */
export function unwrap<T>(answer: Answer<T> | null): T {
  const first = answer?.errors?.[0];
  if (first) throw new AdminError(first.extensions?.code ?? "error", first.message, first.extensions?.reasons);
  if (!answer?.data) throw new AdminError("bad_answer", "The Dan cloud answered in a way the admin app could not read.");
  return answer.data;
}

/** How long a call may take, in seconds. A question can be asked again. An action may have been done all the same, so it gets the longest. */
const ASK_SECONDS = 10;
const FIGURES_SECONDS = 30;
const ACT_SECONDS = 60;

/** No answer came back to an action: nobody here knows whether it was done. */
const LOOK_FIRST = "It may have done it all the same, so look before you try again.";

/** How a call made with the admin's token ended: the code it failed with, or null. */
export type CallEnd = { token: string; code: string | null };
let listener: ((end: CallEnd) => void) | null = null;

/** One place hears how every call ended (src/components/shell.tsx): a sign-in that is over, a cloud that is silent. */
export function watchCalls(listen: (end: CallEnd) => void): () => void {
  listener = listen;
  return () => {
    if (listener === listen) listener = null;
  };
}

/** For a call that goes through this app's own server (src/lib/ai/calls.ts): the cloud said there that the sign-in is over. */
export function heardEnded(token: string): void {
  listener?.({ token, code: "unauthorized" });
}

export async function gql<T>(query: string, variables: Record<string, unknown> = {}, token?: string | null, seconds?: number): Promise<T> {
  const acts = query.startsWith("mutation");
  const limit = AbortSignal.timeout((seconds ?? (acts ? ACT_SECONDS : ASK_SECONDS)) * 1000);
  let code: string | null = null;
  try {
    return unwrap(await post<T>(query, variables, token, limit));
  } catch (error) {
    const known = error instanceof AdminError ? error : lost(limit.aborted, acts);
    code = known.code;
    throw known;
  } finally {
    if (token) listener?.({ token, code });
  }
}

async function post<T>(query: string, variables: Record<string, unknown>, token: string | null | undefined, signal: AbortSignal): Promise<Answer<T> | null> {
  const response = await fetch(`${API_URL}/graphql`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ query, variables }),
    cache: "no-store",
    credentials: "omit",
    signal,
  });
  const text = await response.text().catch(() => {
    // The answer stopped half way because its time was up. Anything else that cannot be read is a bad answer.
    if (signal.aborted) throw signal.reason;
    return "";
  });
  try {
    return JSON.parse(text, withoutTurning) as Answer<T> | null;
  } catch {
    return null;
  }
}

/** Without the marks that turn the direction of the text after them. */
export const unturned = (text: string): string => text.replace(/[\u202A-\u202E\u2066-\u2069]/g, "");

/** A stranger's name or message could show Dan other words with them than it has. An email keeps them: the cloud finds somebody by exactly that. */
function withoutTurning(key: string, value: unknown): unknown {
  return typeof value === "string" && key !== "email" && key !== "ownerEmail" ? unturned(value) : value;
}

/** There was no answer: its time was up, or the connection failed. */
function lost(timedOut: boolean, acts: boolean): AdminError {
  const [code, words] = timedOut ? ["no_answer", "The Dan cloud did not answer in time."] : ["unreachable", "The Dan cloud could not be reached."];
  return new AdminError(code, acts ? `${words} ${LOOK_FIRST}` : words);
}

// ---------------------------------------------------------------- types

export type Service = { name: string; state: "ok" | "off" | "down"; detail: string };
export type Deal = { percentBp: number; fixedPence: number; capPence: number; freeCardOrders: number; offerOrdersPerMonth: number; offerMonths: number };
/**
 * A shop without its figures, which are asked for apart (`getUsages`): one
 * shop whose own database cannot be read must not take the names away.
 */
export type Shop = {
  id: string;
  name: string;
  addressName: string | null;
  /** Dan's own status: `closed` is a shop Dan suspended. Whether its owner has it open is `ShopNow`. */
  status: "open" | "closed" | "demo";
  ownerEmail: string | null;
  createdAt: string;
  domains: string[];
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
  test: boolean;
};
/** One shop's own page asks for its own address too. */
export type OneShop = Shop & {
  /** Its own <address>.dan.partners is switched on. It works on Dan Pro, and always for a demo. */
  subdomain: boolean;
  /** https://<address>.dan.partners. */
  subdomainAddress: string;
};
/**
 * What only the running shop can say (DAN-88, DAN-227). To ask is to start the
 * shop in the cloud, and the answer is about its owner's own switch: so it is
 * asked for one shop opened on purpose, and never for a suspended one, which
 * would say Yes (`askNow` in src/lib/shop.ts).
 */
export type ShopNow = {
  /** The owner has the shop open for online and table orders, why, and since when. Null when it cannot be read. */
  opening: { open: boolean; reason: "owner" | "no_dashboard"; since: string | null } | null;
  /** A dashboard is open on some screen now. With none, the cloud closes the shop after five minutes. */
  dashboardOpen: boolean;
  /** The shop's own Uber Direct account is connected (DAN-61). */
  uberConnected: boolean;
  /** The ways to order that work, by the rule its ordering site goes by: switched on, and with a payment that is ready. Null when they cannot be read. */
  waysReady: {
    table: boolean;
    collection: boolean;
    delivery: boolean;
    /** It sells food and has no phone number, and the cloud opens no such shop (DAN-273). One that is open stays open. */
    phoneNeeded: boolean;
    /** Its owner has not said who runs it, and the cloud opens no such shop (DAN-312). One that is open stays open. */
    businessNeeded: boolean;
  } | null;
  /** How many items customers can see, sold out or not: drafts are left out. Null when they cannot be read. */
  itemsForSale: number | null;
};
/**
 * Who runs the shop (DAN-312), as its owner said it: the business that Dan's
 * terms bind. A company has all three of its registration's lines, a sole
 * trader and a partnership have none.
 */
export type Business = {
  kind: "company" | "sole_trader" | "partnership" | "other";
  legalName: string;
  companyNumber: string | null;
  registeredIn: "england_and_wales" | "scotland" | "northern_ireland" | null;
  registeredOffice: string | null;
  businessAddress: string;
  /** Where customers write. Not always the address the owner signs in with. */
  email: string;
  vatNumber: string | null;
  /** When and by whom it was ticked that they may agree to Dan's terms for this business. */
  allowedAt: string;
  allowedBy: string;
};
export type Plan = "BASIC" | "PRO";
export type Order = { number: number; createdAt: string; status: string; source: string; fulfilment: string; totalPence: number; payment: string };
/** What someone said about their shop as they asked to join (DAN-238), as they wrote it. What they left out is empty. */
export type WaitingAnswers = { at: string; shopType: string; shopName: string; pos: string; services: string[]; heardFrom: string; message: string };
/** Someone on the waiting list. What state they are in is worked out in src/lib/person.ts. */
export type WaitingEntry = {
  email: string;
  /** When they came on the list. For someone Dan invited by hand that is the invite. */
  askedAt: string;
  /** When they last sent the form. Null when they never did, or when that was before it was kept (DAN-240). */
  lastSentAt: string | null;
  invitedAt: string | null;
  /** They sent the form again after the invite and have no shop: they wait for Dan once more (DAN-268). */
  askedAgainAt: string | null;
  /** The shop they have now, one Dan suspended too. */
  shopId: string | null;
  /** They had a shop, it was removed for good, and they have none now. */
  shopRemoved: boolean;
  /** Newest first, and empty when they left an email alone. */
  answers: WaitingAnswers[];
};
export type Terms = { version: string; publishedAt: string; text: string };
export type Activity = { at: string; email: string; action: string; shop: string | null; detail: string };
export type Session = { token: string; email: string; endsAt: string };
/** A demo shop (DAN-105): anyone can order from it and open its dashboard as a visitor. Its orders go after two hours. */
export type DemoShop = Pick<OneShop, "id" | "name" | "addressName" | "createdAt" | "subdomain" | "subdomainAddress"> & {
  /** Orders made since midnight that are still there: a demo's go after two hours. */
  ordersToday: number;
};
/** A new demo shop, copied from one of the demos (`from`, its id or address name). The cloud checks the address name like any shop's. */
export type NewDemoShop = { addressName: string; name: string; nameZh: string; from: string };
/** A new test shop (DAN-160): made from a demo (`from`), which gives it its kind of shop, on a plan, for an owner email no shop has. */
export type NewTestShop = NewDemoShop & { plan: Plan; ownerEmail: string };
/**
 * A key of Dan's own at an AI provider, for Ask AI (DAN-281). The key itself
 * never comes to a browser. Not an `AiKey`, which lets an outside assistant in.
 */
export type ProviderKey = {
  id: string;
  provider: KeyProvider;
  label: string;
  /** The key's last 4 characters. */
  last4: string;
  /** The model that a new chat starts with. */
  defaultModel: string | null;
  /** A new chat starts with this key. */
  isDefault: boolean;
  addedBy: string;
  addedAt: string;
  replacedBy: string | null;
  replacedAt: string | null;
  lastUsedAt: string | null;
};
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
const SHOP = `id name addressName status ownerEmail createdAt domains
  cards { stripeConnected stripeReady till squareConnected squareReady termsAccepted acceptedDeal { ${DEAL} } ownDeal { ${DEAL} } } plan test`;

// ---------------------------------------------------------------- calls

export const signInAdmin = (googleIdToken: string) =>
  gql<{ signInAdmin: Session }>("mutation($t: String!) { signInAdmin(googleIdToken: $t) { token email endsAt } }", { t: googleIdToken }).then((d) => d.signInAdmin);

/** Ends this sign-in in the cloud too. False when the cloud did not hear it: the sign-in then lives on there, and Dan is told. */
export const signOut = (token: string) =>
  gql<{ signOut: boolean }>("mutation { signOut }", {}, token, ASK_SECONDS).then(
    () => true,
    (error: unknown) => error instanceof AdminError && error.code === "unauthorized",
  );

/**
 * Who is signed in, and when the sign-in ends: 30 days after its last use,
 * which this call is (DAN-124). It needs nothing but the cloud and its
 * database, so it also says whether those two are well (src/lib/connection.ts).
 */
export const getMe = (token: string) => gql<{ me: { email: string; endsAt: string | null } }>("{ me { email endsAt } }", {}, token).then((d) => d.me);

/** Ends every admin sign-in for this email, on every device, this one included (DAN-124). How many ended. */
export const signOutEverywhere = (token: string) => gql<{ signOutEverywhere: number }>("mutation { signOutEverywhere }", {}, token).then((d) => d.signOutEverywhere);

/** The services Dan runs on, as far as the cloud can say: which answer, and which are set up. It reads Dan's own fee from Stripe each time. */
export const getServices = (token: string) =>
  gql<{ overview: { services: Service[] } }>("{ overview { services { name state detail } } }", {}, token).then((d) => d.overview.services);

/** Every real and test shop, newest first. Demos have a list of their own. */
export const getShops = (token: string) => gql<{ shops: Shop[] }>(`{ shops { ${SHOP} } }`, {}, token).then((d) => d.shops);

/** One shop, a demo too, by its id or address name. */
export const getShop = (token: string, id: string) =>
  gql<{ shop: OneShop }>(`query($id: String!) { shop(id: $id) { ${SHOP} subdomain subdomainAddress } }`, { id }, token).then((d) => d.shop);

/** A shop's main address, with its own addresses as they were at the same moment. */
export type MainAddress = Pick<OneShop, "domains" | "subdomainAddress"> & { mainAddress: string };

/**
 * The address a shop's QR codes and links carry now, in full (DAN-258). Asked
 * apart, only for the question that says it: a cloud from before does not know
 * the field, and would refuse the whole shop with it. Its own addresses come in
 * the same answer, so that a domain added a moment ago is known too.
 */
export const getMainAddress = (token: string, id: string) =>
  gql<{ shop: MainAddress }>("query($id: String!) { shop(id: $id) { mainAddress domains subdomainAddress } }", { id }, token).then((d) => d.shop);

/** The orders of a shop that are not finished yet, and the pence of them paid online: a payment on its way counts too. */
export type OpenOrders = { count: number; paidOnlinePence: number };

/**
 * Asked apart, only for the questions that suspend or remove a shop (DAN-211,
 * text 64): a cloud from before does not know the field, and would refuse the
 * whole shop with it.
 */
export const getOpenOrders = (token: string, id: string) =>
  gql<{ shop: { openOrders: OpenOrders } }>("query($id: String!) { shop(id: $id) { openOrders { count paidOnlinePence } } }", { id }, token).then((d) => d.shop.openOrders);

/** What only the running shop can say. Never for a suspended shop: see `ShopNow`. */
export const getShopNow = (token: string, id: string) =>
  gql<{ shop: ShopNow }>("query($id: String!) { shop(id: $id) { opening { open reason since } dashboardOpen uberConnected waysReady { table collection delivery phoneNeeded businessNeeded } itemsForSale } }", { id }, token).then((d) => d.shop);

/** Who runs it. Asked for its own page only, a suspended shop too: Dan may have to write to them. Null until its owner has said. */
export const getBusiness = (token: string, id: string) =>
  gql<{ shop: { business: Business | null } }>(
    "query($id: String!) { shop(id: $id) { business { kind legalName companyNumber registeredIn registeredOffice businessAddress email vatNumber allowedAt allowedBy } } }",
    { id },
    token,
  ).then((d) => d.shop.business);

/** Orders and sales of one shop, for today, 7 and 30 days, split three ways (DAN-60). */
export const getUsage = (token: string, id: string) =>
  gql<{ shop: { usage: Usage } }>(`query($id: String!) { shop(id: $id) { ${USAGE} } }`, { id }, token, FIGURES_SECONDS).then((d) => d.shop.usage);

/** The figures of every shop by its id. Null for one that could not be read. */
export type Usages = Record<string, Usage | null>;

/** How many shops are read at once when they have to be asked for one by one. */
const AT_ONCE = 4;

/**
 * The figures of every real and test shop. The cloud reads each shop's own
 * database for them, and one that fails takes the whole answer with it. Then
 * each shop is asked for by itself, so that only that one is missing.
 */
export async function getUsages(token: string): Promise<Usages> {
  try {
    const { shops } = await gql<{ shops: { id: string; usage: Usage }[] }>(`{ shops { id ${USAGE} } }`, {}, token, FIGURES_SECONDS);
    return Object.fromEntries(shops.map((shop) => [shop.id, shop.usage]));
  } catch (error) {
    if (!(error instanceof AdminError) || error.code === "unauthorized" || error.code === "unreachable") throw error;
  }
  // When the cloud's own database is what fails, this says so, and no shop is asked for.
  const { shops } = await gql<{ shops: { id: string }[] }>("{ shops { id } }", {}, token);
  const usages: Usages = {};
  const left = shops.map((shop) => shop.id);
  const reader = async () => {
    for (let id = left.shift(); id !== undefined; id = left.shift()) usages[id] = await getUsage(token, id).catch(() => null);
  };
  await Promise.all(Array.from({ length: AT_ONCE }, reader));
  return usages;
}

/** A shop's latest orders, 1 to 100 of them. Never the customer's name, phone or address. */
export const getRecentOrders = (token: string, id: string, limit: number) =>
  gql<{ recentOrders: Order[] }>(
    "query($id: String!, $n: Int!) { recentOrders(shop: $id, limit: $n) { number createdAt status source fulfilment totalPence payment } }",
    { id, n: limit },
    token,
  ).then((d) => d.recentOrders);

const DEMO_SHOP = "id name addressName ordersToday createdAt subdomain subdomainAddress";

/** The demo shops, by address name (DAN-105). The shop list leaves them out. */
export const getDemoShops = (token: string) => gql<{ demoShops: DemoShop[] }>(`{ demoShops { ${DEMO_SHOP} } }`, {}, token).then((d) => d.demoShops);

export const getWaitlist = (token: string) =>
  gql<{ waitlist: WaitingEntry[] }>(
    "{ waitlist { email askedAt lastSentAt invitedAt askedAgainAt shopId shopRemoved answers { at shopType shopName pos services heardFrom message } } }",
    {},
    token,
  ).then((d) => d.waitlist);
/**
 * Takes somebody off the waiting list, with what they wrote (DAN-227). An
 * unused invite stops working; a shop they made stays. True when they were on it.
 */
export const removeFromWaitlist = (token: string, email: string) =>
  gql<{ removeFromWaitlist: boolean }>("mutation($e: String!) { removeFromWaitlist(email: $e) }", { e: email }, token).then((d) => d.removeFromWaitlist);

export const getTerms = (token: string) => gql<{ terms: Terms | null }>("{ terms { version publishedAt text } }", {}, token).then((d) => d.terms);

/** The newest lines of Dan's own log. The cloud gives 500 at the most. */
export const ACTIVITY_LINES = 500;
export const getActivity = (token: string) =>
  gql<{ activity: Activity[] }>(`{ activity(limit: ${ACTIVITY_LINES}) { at email action shop detail } }`, {}, token).then((d) => d.activity);

/**
 * How the cloud emailed an invite or reset link (DAN-59).
 * Assumed shape, until the cloud names it: `emailDelivery { status message }`
 * on `LinkResult`. `status` is `sent`, `failed` or `not_configured`.
 * `email` stays the address. Absent on a cloud that does not report it.
 */
export type EmailDelivery = { status: string; message?: string | null };
export type LinkResult = { link: string; email: string; emailDelivery?: EmailDelivery | null };
/** An owner's way to a new password goes to the owner alone (DAN-294): `link` is null, but for a cloud that sends no email. */
export type ResetLinkResult = Omit<LinkResult, "link"> & { link: string | null };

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
  linkResult((fields) => gql<{ resetLink: ResetLinkResult }>(`mutation($s: String!) { resetLink(shop: $s) { ${fields} } }`, { s: shop }, token).then((d) => d.resetLink));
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
 * acceptances stay. It cannot be undone. The cloud refuses a demo, and a real
 * shop whose records are still needed (`records_needed`, with why; DAN-318).
 */
export const removeShop = (token: string, shop: string, confirmAddressName: string) =>
  gql<{ removeShop: boolean }>("mutation($s: String!, $c: String!) { removeShop(shop: $s, confirmAddressName: $c) }", { s: shop, c: confirmAddressName }, token).then((d) => d.removeShop);
/** Switches a demo's own <address>.dan.partners on or off (DAN-121). Its main address stays; switched off while main, links go back to order.dan.partners. The cloud refuses a shop that is not a demo. */
export const setDemoSubdomain = (token: string, shop: string, on: boolean) =>
  gql<{ setDemoSubdomain: DemoShop }>(`mutation($s: String!, $on: Boolean!) { setDemoSubdomain(shop: $s, on: $on) { ${DEMO_SHOP} } }`, { s: shop, on }, token).then(
    (d) => d.setDemoSubdomain,
    (error: unknown) => {
      const words = error instanceof AdminError ? ADDRESS_REFUSED[error.code] : undefined;
      throw words ? new AdminError((error as AdminError).code, words) : error;
    },
  );
/** The cloud words these two in both languages, for a shop's owner. This app is in English (DAN-258). */
const ADDRESS_REFUSED: Record<string, string> = {
  address_not_ready: "This address does not work yet. Your QR codes stay on the address that always works.",
  address_not_checked: "Dan could not check just now. Try again in a few minutes.",
};
/** Makes the built-in demos (`BUILT_IN_DEMOS` in src/lib/shop.ts) again where they are missing (DAN-116). Answers the ones it made. */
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

const PROVIDER_KEY = "id provider label last4 defaultModel isDefault addedBy addedAt replacedBy replacedAt lastUsedAt";

/** Dan's keys from AI providers, the default first and then the newest (DAN-281). */
export const getProviderKeys = (token: string) => gql<{ providerKeys: ProviderKey[] }>(`{ providerKeys { ${PROVIDER_KEY} } }`, {}, token).then((d) => d.providerKeys);
/** Adds one. The cloud seals the key at once, and nothing gives it back to a browser. The first one is the default. */
export const addProviderKey = (token: string, input: { provider: KeyProvider; label: string; secret: string }) =>
  gql<{ addProviderKey: ProviderKey }>(`mutation($i: NewProviderKey!) { addProviderKey(input: $i) { ${PROVIDER_KEY} } }`, { i: input }, token).then((d) => d.addProviderKey);
/** Its name, and the model that a new chat starts with, or none. */
export const editProviderKey = (token: string, id: string, label: string, defaultModel: string | null) =>
  gql<{ editProviderKey: ProviderKey }>(`mutation($id: String!, $l: String!, $m: String) { editProviderKey(id: $id, label: $l, defaultModel: $m) { ${PROVIDER_KEY} } }`, { id, l: label, m: defaultModel }, token).then(
    (d) => d.editProviderKey,
  );
/** Puts another key of the same provider in its place. */
export const replaceProviderKey = (token: string, id: string, secret: string) =>
  gql<{ replaceProviderKey: ProviderKey }>(`mutation($id: String!, $s: String!) { replaceProviderKey(id: $id, secret: $s) { ${PROVIDER_KEY} } }`, { id, s: secret }, token).then((d) => d.replaceProviderKey);
export const setDefaultProviderKey = (token: string, id: string) =>
  gql<{ setDefaultProviderKey: ProviderKey }>(`mutation($id: String!) { setDefaultProviderKey(id: $id) { ${PROVIDER_KEY} } }`, { id }, token).then((d) => d.setDefaultProviderKey);
/** Takes it out of the cloud. At the provider it works until Dan deletes it there. */
export const removeProviderKey = (token: string, id: string) =>
  gql<{ removeProviderKey: boolean }>("mutation($id: String!) { removeProviderKey(id: $id) }", { id }, token).then((d) => d.removeProviderKey);

/** Where an AI assistant reaches Dan's admin MCP, with a key in the `X-Dan-Admin-Key` header (DAN-116). */
export const MCP_URL = `${API_URL}/mcp`;

/** Takes a published version of the terms down (DAN-73). Answers the version in force afterwards, or null. */
export const withdrawTerms = (token: string, version: string) =>
  gql<{ withdrawTerms: Pick<Terms, "version"> | null }>("mutation($v: String!) { withdrawTerms(version: $v) { version } }", { v: version }, token).then((d) => d.withdrawTerms);
export const publishTerms = (token: string, version: string, text: string) =>
  gql<{ publishTerms: Terms }>("mutation($v: String!, $t: String!) { publishTerms(version: $v, text: $t) { version publishedAt text } }", { v: version, t: text }, token).then((d) => d.publishTerms);
