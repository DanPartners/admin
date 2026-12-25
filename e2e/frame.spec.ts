import type { Page } from "@playwright/test";
import { aMoment, change, cloud, EMAIL, expect, fits, OFF, on, stampOf, test } from "./dan";

/* The frame round every page: the menu, the bar on a phone, Search, the questions, and what it says when somebody is silent (DAN-227). */

test.skip(!on, OFF);
test.beforeEach(async ({ page }) => page.setViewportSize({ width: 1440, height: 900 }));

const PAGES = [
  ["Home", "/"],
  ["Inbox", "/inbox"],
  ["Shops", "/shops"],
  ["People", "/people"],
  ["Activity", "/activity"],
  ["Terms", "/terms"],
  ["AI keys", "/ai-keys"],
] as const;
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name, exact: true });
/** The menu draws some things twice, for a computer and for a phone, and shows one. */
const menuLink = (page: Page, name: string) => page.locator(".menu, .bar").getByRole("link", { name: new RegExp(`^${name}\\b`) }).filter({ visible: true });

test("each page is named in its tab and marked in the menu, and the addresses from before still lead somewhere", async ({ page, join }) => {
  await page.goto("/");
  for (const [name, path] of [...PAGES.slice(1), PAGES[0]]) {
    await menuLink(page, name).click();
    await expect(page).toHaveURL(new RegExp(`${path}([?].*)?$`));
    await expect(page).toHaveTitle(`${name} · Dan admin`);
    await expect(heading(page, name)).toBeVisible();
    await expect(menuLink(page, name)).toHaveAttribute("aria-current", "page");
    await expect(page.locator('.menu [aria-current="page"]')).toHaveCount(1);
  }

  await page.goto("/waitlist");
  await expect(heading(page, "People")).toBeVisible();
  await page.goto("/domains");
  await expect(page).toHaveURL(/\/inbox\?tab=domains/);
  await page.goto("/demos");
  await expect(page).toHaveURL(/\/shops\?show=demo/);
  await expect(page.locator('[data-testid="demo-row"][data-shop="pearl-party"]')).toBeVisible();
  // An address that never was one says so, and leads back.
  await page.goto("/nothing-here");
  await expect(heading(page, "Not here")).toBeVisible();
  await page.getByRole("link", { name: "Go to Home" }).click();
  await expect(heading(page, "Home")).toBeVisible();

  // A shop's page has the shop's name. A browser gives a tab's name back with single spaces, whatever the owner typed.
  const stamp = stampOf();
  const shop = await join(`Two  Spaces ${stamp}`, `two-spaces-${stamp}`);
  await page.goto(`/shops/${shop.id}`);
  await expect(page).toHaveTitle(`Two Spaces ${stamp} · Dan admin`);
  await menuLink(page, "Shops").click();
  await expect(page).toHaveTitle("Shops · Dan admin");
  // Signed out, the tab says no shop's name.
  await page.goBack();
  await expect(page).toHaveTitle(`Two Spaces ${stamp} · Dan admin`);
  await page.evaluate(() => {
    localStorage.removeItem("dan.admin.session");
    window.dispatchEvent(new StorageEvent("storage", { key: "dan.admin.session" }));
  });
  await expect(page).toHaveTitle("Sign in · Dan admin");
});

test("a phone has a bar of five places, More has the rest, and Sign out everywhere still asks", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/shops");
  await expect(heading(page, "Shops")).toBeVisible();
  const bar = page.locator(".bar");
  await expect(bar.locator(":scope > a, :scope > button")).toHaveText([/^Home/, /^Inbox/, /^Shops/, /^People/, "More"]);
  await expect(page.locator(".menu")).toBeHidden();
  expect((await page.locator(".head").boundingBox())!.height).toBeLessThan(70);

  // Escape closes it and gives the button back to the keyboard.
  const more = bar.getByTestId("menu");
  await more.press("Enter");
  const pages = page.getByTestId("more-pages");
  await expect(pages.getByRole("link")).toHaveText(["Activity", "Terms", "AI keys"]);
  await expect(pages.getByTestId("signed-in-as")).toHaveText(EMAIL);
  await page.keyboard.press("Escape");
  await expect(pages).toBeHidden();
  await expect(more).toBeFocused();

  // A page chosen there opens, and the menu is closed again.
  await more.click();
  await pages.getByRole("link", { name: "Terms" }).click();
  await expect(heading(page, "Terms")).toBeVisible();
  await expect(pages).toBeHidden();
  await expect(more).toHaveAttribute("aria-current", "true");

  await more.click();
  await page.getByTestId("sign-out-everywhere").click();
  const question = page.getByTestId("sign-out-everywhere-dialog");
  await expect(question).toContainText(`Every admin sign-in of ${EMAIL} ends`);
  await question.getByRole("button", { name: "Keep as it is" }).click();
  await expect(question).toBeHidden();
  await expect(heading(page, "Terms")).toBeVisible();
});

test("nothing is wider than the window, at any size from a small phone or 400% zoom to a big screen", async ({ page }) => {
  test.setTimeout(180_000);
  // Upright phones, a phone on its side, tablets, a laptop at 200% and 400% zoom, computers.
  const sizes = [[320, 568], [360, 640], [390, 844], [430, 932], [844, 390], [640, 360], [320, 256], [640, 900], [768, 1024], [820, 1180], [1024, 768], [1180, 820], [1280, 800], [1440, 900], [1920, 1080]];
  for (const path of [...PAGES.map(([, path]) => path), "/shops?show=test", "/shops?show=demo", "/shops/pearl-party", "/people?tab=invited", "/inbox?show=theirs"]) {
    await page.goto(path);
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await fits(page);
    }
  }
});

test("Search opens with Ctrl K and finds a shop, a person and a page with the keyboard alone", async ({ page, join, asDan }) => {
  const stamp = stampOf();
  await join(`Search House ${stamp}`, `search-house-${stamp}`);
  await asDan("mutation($e: String!) { invite(email: $e) { link } }", { e: `search-${stamp}@e2e.example` });
  await page.goto("/terms");
  await expect(heading(page, "Terms")).toBeVisible();

  const search = page.getByTestId("search");
  const first = page.getByTestId("search-hit").first();
  await page.keyboard.press("Control+k");
  await expect(page.getByTestId("search-text")).toBeFocused();
  await page.keyboard.type(`house ${stamp}`);
  await expect(first).toContainText(`Search House ${stamp}`);
  await page.keyboard.press("Enter");
  await expect(heading(page, `Search House ${stamp}`)).toBeVisible();
  await expect(search).toBeHidden();

  // A person: never their email in the address or in the tab's name.
  await page.keyboard.press("Control+k");
  await page.keyboard.type(`search-${stamp}@`);
  await expect(first).toHaveAttribute("data-kind", "person");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/people\/[0-9a-z]+$/);
  await expect(page).toHaveTitle("A person · Dan admin");
  await expect(page.getByRole("main")).toContainText(`search-${stamp}@e2e.example`);

  // Opened again while it still leaves, it has none of the words from before.
  await page.keyboard.press("Control+k");
  await page.keyboard.type("zzz");
  await expect(page.getByTestId("search-none")).toBeVisible();
  await page.keyboard.press("Control+k");
  await page.keyboard.press("Control+k");
  await expect(page.getByTestId("search-text")).toBeFocused();
  await expect(page.getByTestId("search-text")).toHaveValue("");

  // A page, by what it was called before.
  await page.keyboard.type("waiting list");
  await page.keyboard.press("Enter");
  await expect(heading(page, "People")).toBeVisible();

  // An email that Dan does not know can be invited from here.
  await page.keyboard.press("Control+k");
  await page.keyboard.type(`new-${stamp}@e2e.example`);
  await expect(page.locator('[data-testid="search-hit"][data-kind="invite"]')).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("invite-email")).toHaveValue(`new-${stamp}@e2e.example`);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("invite-new-dialog")).toBeHidden();
});

test("a silent database or cloud keeps Dan signed in and says who is silent on every page, until it answers again", async ({ page }) => {
  await page.goto("/shops");
  await expect(page.getByTestId("shop-list")).toBeVisible();
  const line = page.getByTestId("connection");
  await expect(line).toHaveCount(0);

  // The cloud's own answer while its database is silent.
  let silent: "database" | "cloud" | null = "database";
  await page.route(`${cloud}/graphql`, (route) => {
    if (silent === "database") return route.fulfill({ json: { data: null, errors: [{ message: "Something went wrong. Try again.", extensions: { code: "internal" } }] } });
    return silent === "cloud" ? route.abort() : route.fallback();
  });
  // A page that has read nothing yet: what was read a moment ago is not asked again.
  await menuLink(page, "Terms").click();
  await expect(line).toContainText("Dan's cloud answers, but its database does not. Every shop may be affected.");
  await expect(menuLink(page, "Home")).toBeVisible();
  await menuLink(page, "Activity").click();
  await expect(line).toBeVisible();

  silent = "cloud";
  await line.getByRole("button", { name: "Try again" }).click();
  await expect(line).toContainText("Dan's cloud does not answer.");

  silent = null;
  await line.getByRole("button", { name: "Try again" }).click();
  await expect(line).toHaveCount(0);
  await expect(page.getByTestId("activity-entry").first()).toBeVisible();
});

test("a device with no connection says that it is the device", async ({ page, context }) => {
  await page.goto("/shops");
  await expect(page.getByTestId("shop-list")).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByTestId("connection")).toContainText("No connection on this device.");
  await context.setOffline(false);
  await expect(page.getByTestId("connection")).toHaveCount(0);
});

test("the Inbox's number is there only once both of its lists are read", async ({ page }) => {
  let refused = true;
  await page.route(`${cloud}/graphql`, (route) =>
    refused && route.request().postData()?.includes("domainRequests")
      ? route.fulfill({ json: { data: null, errors: [{ message: "Not now.", extensions: { code: "rate_limited" } }] } })
      : route.fallback(),
  );
  await page.goto("/people");
  await expect(heading(page, "People")).toBeVisible();
  await expect(page.locator("[aria-busy=true]")).toHaveCount(0);
  await expect(page.getByTestId("waiting-number")).toHaveCount(0);
  refused = false;
  await change(page, { waitlist: () => [{ email: "mei@lotus.example", askedAt: new Date().toISOString(), lastSentAt: null, invitedAt: null, askedAgainAt: null, shopId: null, shopRemoved: false, answers: [] }], domainRequests: () => [] });
  await page.reload();
  await expect(page.getByTestId("waiting-number").filter({ visible: true })).toHaveText("1");
});

test("a question that stops a shop has the focus on the safe answer, and a second quick press is never a yes", async ({ page, join, asDan }) => {
  const stamp = stampOf();
  const shop = await join(`Slip ${stamp}`, `slip-${stamp}`);
  await page.goto(`/shops/${shop.address}`);
  await page.getByRole("button", { name: `More for ${shop.name}` }).filter({ visible: true }).click();
  await page.getByTestId("close-shop").click();
  const question = page.getByTestId("close-shop-dialog");
  await expect(question).toContainText(`Suspend ${shop.name}?`);
  // The yes comes first, as in the layout Dan knows, and the focus is on the other one.
  await expect(question.getByRole("button")).toHaveText(["Suspend shop", "Keep as it is"]);
  await expect(page.getByTestId("close-shop-cancel")).toBeFocused();
  await page.getByTestId("close-shop-confirm").dispatchEvent("click", { detail: 2 });
  await expect(question).toBeVisible();
  await aMoment(page);
  await page.keyboard.press("Enter");
  await expect(question).toBeHidden();
  expect((await asDan<{ shop: { status: string } }>("query($id: String!) { shop(id: $id) { status } }", { id: shop.id })).shop.status).not.toBe("closed");
});

test("a link that is shown once is not lost by a slip: Close, Escape, the menu and Back ask first, until it is copied", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  // This cloud sends no email, so the link stays in the question.
  await page.goto("/shops");
  await expect(heading(page, "Shops")).toBeVisible();
  await menuLink(page, "People").click();
  await page.getByTestId("invite-new").filter({ visible: true }).click();
  await page.getByTestId("invite-email").fill(`once-${stampOf()}@e2e.example`);
  await page.getByTestId("invite-new-confirm").click();
  const question = page.getByTestId("invite-new-dialog");
  const link = await page.getByTestId("shown-value").inputValue();
  expect(link).toMatch(/\/join#[0-9a-f]{64}$/);

  for (const slip of [() => page.getByTestId("shown-close").click(), () => page.keyboard.press("Escape"), () => page.goBack()]) {
    await aMoment(page);
    await slip();
    await expect(question).toContainText("Leave without copying it?");
    await aMoment(page);
    await question.getByRole("button", { name: "Stay here" }).click();
    await expect(page.getByTestId("shown-value")).toHaveValue(link);
  }
  await expect(heading(page, "People")).toBeVisible();

  await aMoment(page);
  await page.getByTestId("shown-copy").click();
  await expect(page.getByTestId("shown-copy")).toContainText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);
  await page.getByTestId("shown-close").click();
  await expect(question).toBeHidden();
  // Closed, the link is gone from the page and not only hidden.
  await expect(page.getByTestId("shown-value")).toHaveCount(0);
  expect(await page.content()).not.toContain(link.split("#")[1]);
});
