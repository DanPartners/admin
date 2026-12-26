import { expect, test, type Page } from "@playwright/test";
import { APP, cloud, EMAIL, KEY, OFF, on, refusal, type Session } from "./dan";

/* Who gets into Dan's admin, for how long, and what the page says when nobody is in. */

test.skip(!on, OFF);
test.beforeEach(async ({ page }) => page.setViewportSize({ width: 1440, height: 900 }));

const form = (page: Page) => page.getByTestId("stand-in-sign-in");
const signedIn = (page: Page) => expect(page.getByRole("button", { name: `Your account, ${EMAIL}` })).toBeVisible();
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "null") as Session | null, KEY);

async function signIn(page: Page, email = EMAIL) {
  await form(page).getByLabel("Email").fill(email);
  await form(page).getByRole("button", { name: "Sign in with the stand-in" }).click();
}

test("only the admin accounts sign in, and signing out ends it in the cloud too (DAN-46)", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByTestId("company-line")).toContainText("Slashie Ltd, registered in England and Wales, company no. 17276315.");
  // Another Google account is refused by the cloud, in its own words.
  await signIn(page, "someone@gmail.com");
  await expect(page.getByTestId("problem")).toHaveText("That Google account cannot sign in to Dan's admin.");

  await signIn(page);
  await signedIn(page);
  await expect(page.getByRole("heading", { level: 1, name: "Home" })).toBeVisible();
  const { token } = (await stored(page))!;

  await page.getByTestId("account").click();
  await expect(page.getByTestId("account-menu").getByTestId("signed-in-as")).toHaveText(EMAIL);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(form(page)).toBeVisible();
  // It was Dan's own wish, so nothing is said about it.
  await expect(page.getByTestId("why-out")).toHaveCount(0);
  await expect.poll(() => refusal(request, token, "{ me { email } }")).toBe("unauthorized");
});

test("Dan stays signed in across tabs and after closing them, and Sign out everywhere ends them all in every tab (DAN-124)", async ({ page, context, request }) => {
  await page.goto("/");
  await signIn(page);
  await signedIn(page);
  const session = (await stored(page))!;
  const days = (Date.parse(session.endsAt) - Date.now()) / 86_400_000;
  expect(days).toBeGreaterThan(29.9);
  expect(days).toBeLessThan(30.1);

  // A new tab is signed in, and still is once the first one closes.
  const other = await context.newPage();
  await other.setViewportSize({ width: 1440, height: 900 });
  await other.goto("/shops");
  await signedIn(other);
  await page.close();
  await other.reload();
  await signedIn(other);

  // A sign-in the old version kept for one tab is moved into the browser's storage, so nobody is signed out by an update.
  const first = await context.newPage();
  await first.setViewportSize({ width: 1440, height: 900 });
  await first.goto("/");
  await signedIn(first);
  await first.evaluate(
    ([key, raw]) => {
      localStorage.clear();
      sessionStorage.setItem(key, raw);
    },
    [KEY, JSON.stringify(session)] as const,
  );
  await first.reload();
  await signedIn(first);
  expect(await first.evaluate((key) => [sessionStorage.getItem(key), localStorage.getItem(key) !== null], KEY)).toEqual([null, true]);
  await other.reload();
  await signedIn(other);

  // It asks first, then every tab is signed out and the token no longer works.
  await expect(first.getByTestId("sign-out-everywhere")).toHaveCount(0);
  await first.getByTestId("account").click();
  await first.getByTestId("sign-out-everywhere").click();
  await expect(first.getByTestId("sign-out-everywhere-dialog")).toContainText(`Every admin sign-in of ${EMAIL} ends`);
  await first.getByTestId("sign-out-everywhere-confirm").click();
  await expect(form(first)).toBeVisible();
  await expect(form(other)).toBeVisible();
  await expect(first.getByTestId("stay-signed-in")).toHaveText("You stay signed in on this browser until 30 days after you last use it. On a shared computer, sign out when you finish.");
  expect(await refusal(request, session.token, "{ me { email } }")).toBe("unauthorized");

  // It is on record, among the sign-ins and not the changes.
  await signIn(first);
  await signedIn(first);
  await first.getByRole("link", { name: "Activity", exact: true }).click();
  await first.getByRole("button", { name: /^Sign-ins/ }).filter({ visible: true }).click();
  await expect(first.getByTestId("activity-entry").filter({ hasText: "Signed out everywhere" }).first()).toBeVisible();
});

test("a sign-in that has ended says so and leads back to the same page, and a sign-out the cloud did not hear says that (DAN-227)", async ({ page, request }) => {
  await page.goto("/");
  await signIn(page);
  await signedIn(page);
  const { token } = (await stored(page))!;

  // Ended from another device: the next thing a page asks tells it. Activity has read nothing yet.
  await page.goto("/shops?show=demo");
  await expect(page.getByTestId("demo-row").first()).toBeVisible();
  await request.post(`${cloud}/graphql`, { headers: { origin: APP, authorization: `Bearer ${token}` }, data: { query: "mutation { signOut }" } });
  await page.getByRole("link", { name: "Activity", exact: true }).click();
  await expect(page.getByTestId("why-out")).toHaveText("Your sign-in has ended. Sign in again, and the page you were on opens.");
  await signIn(page);
  await expect(page.getByRole("heading", { level: 1, name: "Activity" })).toBeVisible();

  // The cloud does not hear the sign-out: this browser is signed out all the same, and says what that leaves.
  await page.route(`${cloud}/graphql`, (route) => (route.request().postData()?.includes("signOut") ? route.abort() : route.fallback()));
  await page.getByTestId("account").click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByTestId("why-out")).toContainText("You are signed out here, but Dan's cloud did not hear it.");
  // Nothing of the sign-in is kept, only the reason, so that a reload and the other tabs say it too.
  expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).toBe("here_only");
});
