import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join as pathOf } from "node:path";
import { expect, test as base, type APIRequestContext, type Page } from "@playwright/test";

/*
 * What the browser tests share. They run against a real Dan cloud and the
 * stand-in for Google (README, "Testing"): opt in with DAN_E2E_ADMIN=1.
 *
 * All but the tests about signing in use one sign-in, because the cloud takes
 * ten in five minutes from one address. Each test makes the shops and people
 * it needs, so they run in any order and on a database that is kept.
 */
export const on = Boolean(process.env.DAN_E2E_ADMIN);
export const OFF = "Set DAN_E2E_ADMIN=1 with a cloud and the stand-in for Google (README, Testing).";
export const cloud = process.env.DAN_E2E_CLOUD ?? "http://localhost:2290";
export const dashboard = process.env.DAN_E2E_DASHBOARD_ORIGIN ?? "http://localhost:3000";
const google = process.env.DAN_E2E_STAND_IN_GOOGLE ?? "http://127.0.0.1:9140";

export const APP = "http://localhost:3010";
export const EMAIL = "admin@slashie.app";
export const KEY = "dan.admin.session";

export type Session = { token: string; email: string; endsAt: string };
export type Ask = <T = Record<string, never>>(query: string, variables?: Record<string, unknown>) => Promise<T>;
type Answer<T> = { data?: T; errors?: { message: string; extensions?: { code?: string } }[] };

/** Asks the cloud as a page of that site would, with that token, and expects no refusal. */
function asker(request: APIRequestContext, origin: string, token?: string): Ask {
  return async <T>(query: string, variables: Record<string, unknown> = {}) => {
    const answer = await request.post(`${cloud}/graphql`, { headers: { origin, ...(token ? { authorization: `Bearer ${token}` } : {}) }, data: { query, variables } });
    const body = (await answer.json()) as Answer<T>;
    expect(body.errors, `${query}: ${JSON.stringify(body.errors)}`).toBeUndefined();
    return body.data as T;
  };
}

/** The code an admin question is refused with, or null. */
export async function refusal(request: APIRequestContext, token: string, query: string): Promise<string | null> {
  const answer = await request.post(`${cloud}/graphql`, { headers: { origin: APP, authorization: `Bearer ${token}` }, data: { query } });
  return ((await answer.json()) as Answer<unknown>).errors?.[0]?.extensions?.code ?? null;
}

/** Somebody makes their shop with an invite, as the dashboard does: their token, or the code they are refused with. */
export async function joinWith(request: APIRequestContext, link: string, name: string, address: string): Promise<{ token: string | null; code: string | null }> {
  const input = { invite: link.split("#")[1], ownerName: "Pat", password: "three small words", shopName: name, addressName: address };
  const answer = await request.post(`${cloud}/graphql`, { headers: { origin: dashboard }, data: { query: "mutation($input: JoinInput!) { join(input: $input) { token } }", variables: { input } } });
  const { data, errors } = (await answer.json()) as Answer<{ join: { token: string } | null }>;
  return { token: data?.join?.token ?? null, code: errors?.[0]?.extensions?.code ?? null };
}

/** A new sign-in of Dan's, without the page. */
export async function newSession(request: APIRequestContext): Promise<Session> {
  const { idToken } = (await (await request.get(`${google}/token?email=${encodeURIComponent(EMAIL)}`)).json()) as { idToken: string };
  const { signInAdmin } = await asker(request, APP)<{ signInAdmin: Session }>("mutation($t: String!) { signInAdmin(googleIdToken: $t) { token email endsAt } }", { t: idToken });
  return signInAdmin;
}

/** Puts one dish on sale. Whoever has just joined has none, so nobody can order there yet. */
export async function putOnSale({ asOwner }: NewShop) {
  const { createCategory } = await asOwner<{ createCategory: { id: string } }>('mutation { createCategory(input: { nameEn: "Rice" }) { id } }');
  await asOwner('mutation($c: String!) { createItem(input: { number: 81, categoryId: $c, nameEn: "Egg fried rice", pricePence: 420 }) { id } }', { c: createCategory.id });
}

/** Its owner says who runs it. Until then the cloud opens no shop, and a new one is not open yet (DAN-312). */
export async function saysWhoRunsIt({ asOwner }: NewShop) {
  await asOwner('mutation { saveBusiness(input: { kind: sole_trader, legalName: "Pat Wong", businessAddress: "12 High Street, Reading, RG1 2AB", email: "orders@harbour.example", allowed: true }) { legalName } }');
}

/** What sets one run's shops and people apart from another's. */
export const stampOf = () => Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36).padStart(2, "0");

export type NewShop = { id: string; name: string; address: string; email: string; asOwner: Ask };

type Dan = {
  /** Dan's sign-in, which the whole run shares. */
  session: Session;
  /** The cloud, asked as Dan. */
  asDan: Ask;
  /** Somebody Dan invites, who joins as the dashboard does. */
  join: (name: string, address: string) => Promise<NewShop>;
  /** What the page asked the cloud for, in order: each question's words. */
  asked: string[];
};

export const test = base.extend<Dan>({
  // It is kept beside the results, because every failed test starts a new worker. A test about signing out may have ended it.
  session: async ({ request }, give, { project: { outputDir } }) => {
    const file = pathOf(outputDir, "sign-in.json");
    const kept = await readFile(file, "utf8").then((text) => JSON.parse(text) as Session, () => null);
    const session = kept && !(await refusal(request, kept.token, "{ me { email } }")) ? kept : await newSession(request);
    await mkdir(outputDir, { recursive: true });
    await writeFile(file, JSON.stringify(session));
    await give(session);
  },
  page: async ({ page, session }, give) => {
    const refused: string[] = [];
    page.on("console", (message) => {
      if (message.text().includes("Content Security Policy")) refused.push(message.text());
    });
    await signedInAs(page, session);
    await give(page);
    // An answer that `change` was still reading when the test ended is no fault.
    await page.unrouteAll({ behavior: "ignoreErrors" });
    expect(refused, "what the app's own policy (next.config.ts) kept a page from loading").toEqual([]);
  },
  asDan: async ({ request, session }, give) => give(asker(request, APP, session.token)),
  join: async ({ request, asDan }, give) =>
    give(async (name, address) => {
      const email = `${address}@e2e.example`;
      const { invite } = await asDan<{ invite: { link: string } }>("mutation($e: String!) { invite(email: $e) { link } }", { e: email });
      const { token, code } = await joinWith(request, invite.link, name, address);
      expect(code).toBeNull();
      const { shop } = await asDan<{ shop: { id: string } }>("query($id: String!) { shop(id: $id) { id } }", { id: address });
      return { id: shop.id, name, address, email, asOwner: asker(request, dashboard, token!) };
    }),
  asked: async ({ page }, give) => {
    const asked: string[] = [];
    page.on("request", (request) => {
      if (request.url() === `${cloud}/graphql` && request.method() === "POST") asked.push((request.postDataJSON() as { query: string }).query);
    });
    await give(asked);
  },
});

/** The page opens signed in. Once it has signed out it stays signed out. */
export async function signedInAs(page: Page, session: Session) {
  await page.addInitScript(
    ([key, value]) => {
      if (sessionStorage.getItem("e2e.signed-in")) return;
      sessionStorage.setItem("e2e.signed-in", "1");
      localStorage.setItem(key, value);
    },
    [KEY, JSON.stringify(session)] as const,
  );
}

/** Somebody sends the form on Dan's website, as `joinWaitlist` takes it. */
export async function sendTheForm(request: APIRequestContext, email: string, answers?: Record<string, unknown>) {
  const { joinWaitlist } = await asker(request, dashboard)<{ joinWaitlist: boolean }>("mutation($e: String!, $a: WaitlistAnswersInput) { joinWaitlist(email: $e, answers: $a) }", { e: email, a: answers });
  expect(joinWaitlist).toBe(true);
}

/** Changes what the page is told, for a state that cannot be made on one cloud. By the field an answer holds. */
export async function change(page: Page, changes: Record<string, (value: never) => unknown>) {
  await page.route(`${cloud}/graphql`, async (route) => {
    const response = await route.fetch();
    const answer = (await response.json()) as { data?: Record<string, unknown> };
    for (const [field, to] of Object.entries(changes)) if (answer.data && field in answer.data) answer.data[field] = to(answer.data[field] as never);
    await route.fulfill({ response, json: answer });
  });
}

/** A press right after something opened or closed is dropped (`src/lib/double-press.ts`), and a test is quicker than anybody's hand. */
export const aMoment = (page: Page) => page.waitForTimeout(550);

/** The question that a button opened, by its id in `src/components/asks.tsx`. */
export const question = (page: Page, id: string) => page.getByTestId(`${id}-dialog`);
export async function sayYes(page: Page, id: string) {
  await expect(question(page, id)).toBeVisible();
  await aMoment(page);
  await page.getByTestId(`${id}-confirm`).click();
}
/** What was done, in the line over the foot of the page. */
export const said = (page: Page) => page.getByTestId("notice");
/** The newest line of the log that says this was done, with these words in it. On a database that is kept there are others. */
export const logged = (page: Page, action: string, about: string | RegExp) => page.locator(`[data-testid="activity-entry"][data-action="${action}"]`).filter({ hasText: about }).first();

/** Upright phones, a phone on its side, tablets, a laptop at 200% and 400% zoom, computers. */
export const SIZES = [[320, 568], [360, 640], [390, 844], [430, 932], [844, 390], [640, 360], [320, 256], [640, 900], [768, 1024], [820, 1180], [1024, 768], [1180, 820], [1280, 800], [1440, 900], [1920, 1080]] as const;

/** Nothing sticks out of the window sideways, so nothing scrolls that way. */
export async function fits(page: Page) {
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("[aria-busy=true]").filter({ visible: true })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), page.url()).toBeLessThanOrEqual(0);
}

export { expect };
