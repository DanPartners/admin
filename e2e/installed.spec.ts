import type { BrowserContext, Page } from "@playwright/test";
import { expect, KEY, OFF, on, signedInAs, test, type Session } from "./dan";

/* Dan admin as an app of its own on a phone or a computer (DAN-227). */

test.skip(!on, OFF);

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1";
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, userAgent: IPHONE };
const COOKIE = "__Secure-dan-admin-sign-in";

/** The word only an iPhone's and an iPad's browser knows: false for a page in Safari, true for an app on the home screen. */
const asApple = (context: BrowserContext, standalone: boolean) =>
  context.addInitScript((value) => Object.defineProperty(Navigator.prototype, "standalone", { configurable: true, get: () => value }), standalone);
const handedOver = async (context: BrowserContext) => (await context.cookies()).find((cookie) => cookie.name === COOKIE);
const kept = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "null") as Session | null, KEY);

test("a browser can install it: its name, its icons and where it opens", async ({ page, request }) => {
  await page.goto("/");
  const manifest = await request.get((await page.locator('link[rel="manifest"]').getAttribute("href"))!);
  const { name, short_name, start_url, scope, display, icons, shortcuts } = await manifest.json();
  expect({ name, short_name, start_url, scope, display }).toEqual({ name: "Dan admin", short_name: "Dan admin", start_url: "/", scope: "/", display: "standalone" });
  expect((icons as { sizes: string; purpose?: string }[]).map((icon) => `${icon.sizes} ${icon.purpose ?? "any"}`)).toEqual(["192x192 any", "512x512 any", "512x512 maskable"]);
  for (const { src } of [...icons, { src: await page.locator('link[rel="apple-touch-icon"]').getAttribute("href") }]) {
    const icon = await request.get(src);
    expect([src, icon.status(), icon.headers()["content-type"]]).toEqual([src, 200, "image/png"]);
  }
  for (const { url } of shortcuts as { url: string }[]) expect((await request.get(url)).status()).toBe(200);
});

test("Safari hands its sign-in to the app on an iPhone's home screen, only while the page for it is open", async ({ browser, session }) => {
  // In Safari: More has the page, and the cookie is there with it, for that page only.
  const safari = await browser.newContext(PHONE);
  await asApple(safari, false);
  const page = await safari.newPage();
  await signedInAs(page, session);
  await page.goto("/");
  await page.getByTestId("menu").filter({ visible: true }).click();
  expect(await handedOver(safari)).toBeUndefined();
  await page.getByRole("link", { name: "Put on this phone" }).click();
  await expect(page.getByTestId("put-on-phone")).toContainText("Add to Home Screen");
  await expect.poll(() => handedOver(safari)).toMatchObject({ path: "/put-on-this-phone", secure: true, sameSite: "Strict" });
  const along = await safari.cookies();
  expect(along.find((cookie) => cookie.name === COOKIE)!.expires - Date.now() / 1000).toBeLessThanOrEqual(3600);

  // Another page of the app, or leaving it, takes it away. Safari stays signed in.
  await page.getByRole("link", { name: "Shops" }).filter({ visible: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Shops" })).toBeVisible();
  await expect.poll(() => handedOver(safari)).toBeUndefined();
  await page.goto("/put-on-this-phone");
  await expect.poll(() => handedOver(safari)).toBeDefined();
  await page.goto("/sw.js");
  await expect.poll(() => handedOver(safari)).toBeUndefined();
  expect(await kept(page)).not.toBeNull();
  await safari.close();

  // The app's first start has Safari's cookies and nothing else: it is signed in, on Home, and the cookie is gone.
  const app = await browser.newContext(PHONE);
  await asApple(app, true);
  await app.addCookies(along);
  const first = await app.newPage();
  await first.goto("/");
  await expect(first.getByRole("heading", { level: 1, name: "Home" })).toBeVisible();
  await expect(first).toHaveURL("/");
  expect((await kept(first))?.token).toBe(session.token);
  expect(await handedOver(app)).toBeUndefined();
  await first.getByTestId("menu").filter({ visible: true }).click();
  await expect(first.getByTestId("more-pages")).toBeVisible();
  await expect(first.getByRole("link", { name: "Put on this phone" })).toHaveCount(0);
  await app.close();
});

test("an app with no sign-in that came along says how to get one, and a browser that cannot hand one over never tries", async ({ browser, session }) => {
  const app = await browser.newContext(PHONE);
  await asApple(app, true);
  const page = await app.newPage();
  await page.goto("/shops");
  await expect(page.getByTestId("sign-in-in-safari")).toContainText("choose Put on this phone under More");
  await app.close();

  const chrome = await browser.newContext({ ...PHONE, userAgent: IPHONE.replace("Version/26.1", "CriOS/143.0.0.0") });
  await asApple(chrome, false);
  const inChrome = await chrome.newPage();
  await signedInAs(inChrome, session);
  await inChrome.goto("/put-on-this-phone");
  await expect(inChrome.getByTestId("put-elsewhere")).toContainText("Open this page in Safari");
  expect(await handedOver(chrome)).toBeUndefined();
  await chrome.close();

  const computer = await browser.newContext();
  const onComputer = await computer.newPage();
  await signedInAs(onComputer, session);
  await onComputer.goto("/put-on-this-phone");
  await expect(onComputer.getByTestId("put-elsewhere")).toContainText("Here the browser does it by itself");
  expect(await handedOver(computer)).toBeUndefined();
  await computer.close();
});

test("a newer version is offered in the menu, and behind More on a phone, and only a yes loads it", async ({ page }) => {
  let live = "monday";
  await page.route("**/api/version", (route) => route.fulfill({ json: { build: live } }));
  await page.clock.install();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/shops");
  await expect(page.getByRole("heading", { level: 1, name: "Shops" })).toBeVisible();
  const update = page.getByTestId("update-app").filter({ visible: true });
  await expect(update).toHaveCount(0);

  live = "tuesday";
  await page.clock.fastForward("31:00");
  await expect(update).toHaveText("Update");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(update).toHaveCount(0);
  await page.getByRole("button", { name: /^More\b.*a new version is ready$/ }).filter({ visible: true }).click();
  await update.click();
  const question = page.getByTestId("update-app-dialog");
  await expect(question).toContainText("The page loads again, so save what you are typing first.");
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(question).toBeHidden();

  await page.setViewportSize({ width: 1440, height: 900 });
  await update.click();
  const loaded = page.waitForEvent("load");
  await page.getByTestId("update-app-confirm").click();
  await page.clock.runFor(1000);
  await loaded;
  await expect(page.getByRole("heading", { level: 1, name: "Shops" })).toBeVisible();
  await expect(update).toHaveCount(0);
});

test("with no connection the installed app shows Dan's own page, keeps nothing on the device, and Try again opens the page that was asked for", async ({ page, context }) => {
  test.skip(!process.env.DAN_E2E_BUILT, "Only a built app has the worker: npm run build, npm start, and DAN_E2E_BUILT=1.");
  await asApple(context, true);
  await page.goto("/shops");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  expect(await page.evaluate(() => caches.keys())).toEqual([]);

  await context.setOffline(true);
  await page.goto("/people");
  await expect(page.getByRole("heading", { name: "Dan admin could not be reached" })).toBeVisible();
  await page.getByRole("link", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Dan admin could not be reached" })).toBeVisible();
  await context.setOffline(false);
  await page.getByRole("link", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "People" })).toBeVisible();
  await expect(page).toHaveURL("/people");
});
