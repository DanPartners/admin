import { expect, test, type Page } from "@playwright/test";

/**
 * Dan's admin panel (DAN-46), against a real Dan cloud and the stand-in for
 * Google. Opt in with DAN_E2E_ADMIN=1 and a cloud started with
 * DAN_GOOGLE_CLIENT_ID=dan-admin-e2e.apps.googleusercontent.com,
 * DAN_ADMIN_EMAILS=admin@slashie.app,slashie.ltd@gmail.com,
 * DAN_ADMIN_ORIGINS=http://localhost:3010 and
 * DAN_GOOGLE_CERTS_URL=http://127.0.0.1:9140/certs (see README).
 */
const on = Boolean(process.env.DAN_E2E_ADMIN);
const cloud = process.env.DAN_E2E_CLOUD ?? "http://localhost:2290";
const dashboard = process.env.DAN_E2E_DASHBOARD_ORIGIN ?? "http://localhost:3000";

async function signIn(page: Page, email: string) {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.reload();
  const form = page.getByTestId("stand-in-sign-in");
  await form.getByLabel("Email").fill(email);
  await form.getByRole("button", { name: "Sign in with the stand-in" }).click();
}

/** Signed in, as this account: the round button at the end of the header names it. */
const signedIn = (page: Page, email = "admin@slashie.app") => expect(page.getByRole("button", { name: `Account, ${email}` })).toBeVisible();

/** What a list says when nothing in it matches the search. */
const noneMatch = (page: Page, words: string) => expect(page.getByTestId("no-shop-matches")).toHaveText(`No shop matches “${words}”.`);

test("only the admin accounts sign in; Dan invites, opens a shop as its owner, suspends and restores it, sets a deal, and it is all recorded", async ({ page, request }) => {
  test.skip(!on, "Set DAN_E2E_ADMIN=1 with a cloud and the stand-in for Google (see the comment above).");
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 900 });

  // Another Google account is refused by the cloud.
  await signIn(page, "someone@gmail.com");
  await expect(page.getByTestId("problem")).toHaveText("That Google account cannot sign in to Dan's admin.");

  // Dan's account: the overview.
  await signIn(page, "admin@slashie.app");
  await signedIn(page);
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await expect(page.locator('[data-testid="service"][data-service="Database"]')).toContainText("Working");
  await expect(page.locator('[data-testid="count"][data-count="Shops"]')).toBeVisible();

  // Invite someone; join with the link, as they would.
  const stamp = Date.now().toString(36);
  const email = `admin-e2e-${stamp}@e2e.example`;
  await page.getByRole("link", { name: "Waiting list" }).click();
  await page.getByTestId("invite-new").click();
  await expect(page.getByTestId("invite-new-confirm")).toBeDisabled();
  await page.getByTestId("invite-email").fill(email);
  await page.getByTestId("invite-new-confirm").click();
  const link = await page.getByTestId("shown-value").inputValue();
  expect(link).toMatch(/\/join#[0-9a-f]{64}$/);
  await expect(page.getByTestId("email-status")).toBeVisible();
  await expect(page.getByTestId("shown-value")).toBeVisible();
  await expect(page.getByTestId("invite-new-dialog")).not.toContainText("sends no email");
  await page.getByRole("button", { name: "Done" }).click();

  // Send again makes a new link and says the earlier one stops. No mailbox: the link stays on screen.
  const waiting = `admin-e2e-wait-${stamp}@e2e.example`;
  await page.getByTestId("invite-new").click();
  await expect(page.getByTestId("invite-email")).toHaveValue("");
  await page.getByTestId("invite-email").fill(waiting);
  await page.getByTestId("invite-new-confirm").click();
  const firstWaitingLink = await page.getByTestId("shown-value").inputValue();
  expect(firstWaitingLink).toMatch(/\/join#[0-9a-f]{64}$/);
  await page.getByRole("button", { name: "Done" }).click();
  const waitingRow = page.locator(`[data-testid="waiting"][data-email="${waiting}"]`);
  await waitingRow.getByTestId("invite").click();
  await expect(waitingRow.getByTestId("invite-dialog")).toContainText("earlier link stops working");
  await waitingRow.getByTestId("invite-confirm").click();
  const sentAgain = await waitingRow.getByTestId("shown-value").inputValue();
  expect(sentAgain).toMatch(/\/join#[0-9a-f]{64}$/);
  expect(sentAgain).not.toBe(firstWaitingLink);
  await expect(waitingRow.getByTestId("email-status")).toBeVisible();
  await waitingRow.getByRole("button", { name: "Done" }).click();
  // Closed, the link is gone from the page and not only hidden.
  await expect(page.getByTestId("shown-value")).toHaveCount(0);

  // What someone said about their shop is under their email, newest first and as plain text (DAN-238).
  const asked = `admin-e2e-asked-${stamp}@e2e.example`;
  const says = [
    { shopName: "Lotus House 蓮花小館", shopType: "Takeaway", pos: "An old till", services: ["Collection", "Table bookings"], heardFrom: "Facebook", message: "We have 80 dishes.\nSee https://lotus.example <b>today</b>" },
    { message: "And one more thing." },
  ];
  for (const answers of says) {
    const answer = await request.post(`${cloud}/graphql`, {
      headers: { origin: dashboard },
      data: { query: "mutation($e: String!, $a: WaitlistAnswersInput) { joinWaitlist(email: $e, answers: $a) }", variables: { e: asked, a: answers } },
    });
    expect((await answer.json()).data).toEqual({ joinWaitlist: true });
  }
  await page.reload();
  const askedRow = page.locator(`[data-testid="waiting"][data-email="${asked}"]`);
  const said = askedRow.getByTestId("answers");
  await expect(said).toHaveCount(2);
  await expect(said.nth(0)).toContainText("And one more thing.");
  await expect(said.nth(0)).not.toContainText("Till or POS");
  await expect(said.nth(1)).toContainText("Lotus House 蓮花小館, Takeaway");
  await expect(said.nth(1)).toContainText("An old till");
  await expect(said.nth(1)).toContainText("Collection, Table bookings");
  await expect(said.nth(1)).toContainText("Facebook");
  await expect(said.nth(1)).toContainText("See https://lotus.example <b>today</b>");
  await expect(askedRow.getByRole("link")).toHaveCount(0);
  await expect(page.locator(`[data-testid="waiting"][data-email="${waiting}"]`).getByTestId("answers")).toHaveCount(0);

  // They wait for an invite, so they are over the ones invited already, and Overview counts them until Dan invites them (DAN-226).
  await expect(page.getByTestId("waitlist-asked").locator(`[data-email="${asked}"]`)).toHaveCount(1);
  await expect(page.getByTestId("waitlist-invited").locator(`[data-email="${waiting}"]`)).toHaveCount(1);
  const people = page.locator('[data-testid="waiting-for"][data-what="asked"]');
  const count = async () => {
    await page.getByRole("link", { name: "Overview", exact: true }).click();
    await expect(page.getByTestId("waiting-words")).toContainText("waiting for you");
    return (await people.count()) === 0 ? 0 : Number.parseInt((await people.getByRole("heading").textContent()) ?? "", 10);
  };
  const before = await count();
  expect(before).toBeGreaterThan(0);
  await people.getByRole("link", { name: "Invite" }).click();
  await askedRow.getByTestId("invite").click();
  await askedRow.getByTestId("invite-confirm").click();
  await expect(askedRow.getByTestId("shown-value")).toBeVisible();
  await askedRow.getByRole("button", { name: "Done" }).click();
  await expect(page.getByTestId("waitlist-invited").locator(`[data-email="${asked}"]`)).toHaveCount(1);
  expect(await count()).toBe(before - 1);

  // The owner joins as the dashboard does, through the cloud's one GraphQL address (DAN-48 removed `/v1/join`).
  const joined = await request.post(`${cloud}/graphql`, {
    headers: { origin: dashboard },
    data: {
      query: "mutation($input: JoinInput!) { join(input: $input) { token } }",
      variables: { input: { invite: link.split("#")[1], ownerName: "Pat", password: "three small words", shopName: `Admin Test ${stamp}`, addressName: `admin-test-${stamp}` } },
    },
  });
  expect(joined.ok(), await joined.text()).toBeTruthy();
  const answer = (await joined.json()) as { data?: { join?: { token?: string } }; errors?: unknown };
  expect(answer.data?.join?.token, JSON.stringify(answer.errors)).toBeTruthy();

  // The new shop, in the list and on its page.
  await page.getByRole("link", { name: "Shops", exact: true }).click();
  await page.getByTestId("shop-search").fill(`admin-test-${stamp}`);
  const row = page.getByTestId("shop-row");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText(email);
  await row.getByRole("link").click();
  await expect(page.getByRole("heading", { name: `Admin Test ${stamp}` })).toBeVisible();
  // The shop's own id, which the activity log names it by (the page's address uses its address name).
  const shopId = (await page.locator("dt", { hasText: /^Id$/ }).locator("xpath=following-sibling::dd").textContent())!.trim();
  expect(shopId).not.toBe("");
  // Dan's status, apart from the owner's own open and closed (DAN-88).
  await expect(page.getByTestId("shop-status")).toHaveText("Active");
  await expect(page.getByTestId("shop-taking-orders")).toHaveText("Taking orders");
  // Open as owner (DAN-62): a one-time link to the dashboard's support page, for every shop Dan has not suspended.
  await page.getByTestId("open-support").click();
  await page.getByTestId("open-support-confirm").click();
  await expect(page.getByTestId("shown-open")).toHaveAttribute("href", new RegExp(`^${dashboard}/support#[0-9a-f]+$`));
  // The link is not followed here: support sessions themselves are the dashboard's to test.
  await page.getByRole("button", { name: "Not now" }).click();

  // Suspended by Dan, from the More menu and never one press away: its status says so, and support is not offered; restored, it is active again.
  await expect(page.getByTestId("close-shop")).toHaveCount(0);
  await page.getByRole("button", { name: `More for Admin Test ${stamp}` }).click();
  await page.getByTestId("close-shop").click();
  await page.getByTestId("close-shop-confirm").click();
  await expect(page.getByTestId("shop-status")).toHaveText("Suspended");
  await expect(page.getByTestId("open-support")).toHaveCount(0);
  await page.getByTestId("reopen-shop").click();
  await page.getByTestId("reopen-shop-confirm").click();
  await expect(page.getByTestId("shop-status")).toHaveText("Active");
  // Its plan (DAN-109): Dan Basic, until Dan moves it to Dan Pro, and back.
  await expect(page.getByTestId("shop-plan")).toHaveText("Dan Basic");
  await page.getByTestId("change-plan").click();
  await page.getByTestId("change-plan-confirm").click();
  await expect(page.getByTestId("shop-plan")).toHaveText("Dan Pro");
  await page.getByTestId("change-plan").click();
  await page.getByTestId("change-plan-confirm").click();
  await expect(page.getByTestId("shop-plan")).toHaveText("Dan Basic");
  await expect(page.getByTestId("open-support")).toBeVisible();

  // Its own deal.
  await page.getByText("Give this shop its own deal").click();
  await page.locator('input[name="percent"]').fill("0.4");
  await page.locator('input[name="fixed"]').fill("0.10");
  await page.locator('input[name="cap"]').fill("1.00");
  await page.getByTestId("set-deal").click();
  await page.getByTestId("set-deal-confirm").click();
  await expect(page.getByTestId("cards")).toContainText("0.4% + 10p on each order paid online, at most £1.00");

  // A password-reset link stays copyable. Send again issues a new one; the earlier one stops.
  const resetDialog = page.getByTestId("reset-link-dialog");
  await page.getByTestId("reset-link").click();
  await expect(resetDialog).toContainText("stops working");
  await expect(resetDialog).not.toContainText("sends no email");
  await resetDialog.getByRole("button", { name: "Make the link" }).click();
  const reset = await page.getByTestId("shown-value").inputValue();
  expect(reset).toMatch(/\/reset#[0-9a-f]{64}$/);
  await expect(page.getByTestId("email-status")).toBeVisible();
  await expect(page.getByTestId("shown-value")).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByTestId("reset-link")).toHaveText("Send again");
  await page.getByTestId("reset-link").click();
  await expect(resetDialog).toContainText("earlier link stops working");
  await page.getByTestId("reset-link-confirm").click();
  await expect(page.getByTestId("shown-value")).not.toHaveValue(reset);
  const resetAgain = await page.getByTestId("shown-value").inputValue();
  expect(resetAgain).toMatch(/\/reset#[0-9a-f]{64}$/);
  expect(resetAgain).not.toBe(reset);
  await page.getByRole("button", { name: "Done" }).click();

  // Everything is on the activity log, with who did it.
  await page.getByRole("link", { name: "Activity" }).click();
  // This run's own entries: on a database kept between runs, earlier runs' are there too.
  const entry = (action: string, about: string) =>
    page.locator(`[data-testid="activity-entry"][data-action="${action}"]`).filter({ hasText: about }).first();
  await expect(entry("invited", email)).toContainText("admin@slashie.app");
  for (const action of ["reset_link", "opened_support", "closed_shop", "reopened_shop", "set_plan", "set_deal"]) {
    await expect(entry(action, shopId)).toContainText("admin@slashie.app");
  }
  await expect(entry("signed_in", "admin@slashie.app")).toBeVisible();

  // Signing out ends it.
  await page.getByTestId("account").click();
  await expect(page.getByTestId("signed-in-as")).toHaveText("admin@slashie.app");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByTestId("stand-in-sign-in")).toBeVisible();
});

test("Dan lists the demo shops, makes one from Takoyaki Party, switches its own address, opens it as its owner and removes it, and it is all recorded (DAN-105, DAN-121)", async ({ page }) => {
  test.skip(!on, "Set DAN_E2E_ADMIN=1 with a cloud and the stand-in for Google (see the comment above).");
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signIn(page, "admin@slashie.app");
  await signedIn(page);

  // The demos the cloud makes at start, on their own page and not in the shop list.
  await page.getByRole("link", { name: "Demo shops" }).click();
  await expect(page.getByRole("heading", { name: "Demo shops" })).toBeVisible();
  const demoRow = (address: string) => page.locator(`[data-testid="demo-row"][data-shop="${address}"]`);
  for (const address of ["demo", "pearl-party", "mill-lane", "the-oak-room", "elm-and-co"]) await expect(demoRow(address)).toHaveCount(1);
  await expect(demoRow("demo")).toContainText("Takoyaki Party");
  await page.getByRole("link", { name: "Shops", exact: true }).click();
  await expect(page.getByTestId("shop-list")).toBeVisible();
  await page.getByTestId("shop-search").fill("pearl-party");
  await noneMatch(page, "pearl-party");

  // A new demo, copied from Takoyaki Party.
  const stamp = Date.now().toString(36);
  const address = `e2e-demo-${stamp}`;
  await page.getByRole("link", { name: "Demo shops" }).click();
  await page.getByTestId("create-demo").click();
  await expect(page.getByTestId("create-demo-dialog")).toContainText("A copy of a demo");
  await expect(page.getByTestId("create-demo-confirm")).toBeDisabled();
  await page.getByTestId("demo-addressName").fill(address);
  await page.getByTestId("demo-name").fill(`Demo Test ${stamp}`);
  await page.getByTestId("demo-nameZh").fill("測試店");
  await expect(page.getByTestId("demo-from")).toHaveValue("demo");
  await page.getByTestId("create-demo-confirm").click();
  const made = demoRow(address);
  await expect(made).toContainText(`Demo Test ${stamp}`);
  await expect(made.getByTestId("demo-orders-today")).toHaveText("0");

  // An address any shop or demo has is refused, and the cloud says why. The form is empty again.
  await page.getByTestId("create-demo").click();
  await expect(page.getByTestId("demo-addressName")).toHaveValue("");
  await page.getByTestId("demo-addressName").fill(address);
  await page.getByTestId("demo-name").fill("Taken");
  await page.getByTestId("create-demo-confirm").click();
  await expect(page.getByTestId("create-demo-dialog").getByTestId("problem")).toHaveText("Another shop already has that address name.");
  await page.getByTestId("create-demo-dialog").getByRole("button", { name: "Cancel" }).click();

  // Its own address (DAN-121): Pearl Party's is on; a copy starts with it off. Dan switches it, after a confirm.
  await expect(demoRow("pearl-party").getByTestId("demo-own-address-switch")).toHaveAttribute("aria-checked", "true");
  const own = made.getByTestId("demo-own-address-switch");
  await expect(own).toHaveAttribute("aria-checked", "false");
  await own.click();
  await expect(made.getByTestId("demo-own-address-switch-dialog")).toContainText(`Switch on ${address}.`);
  await made.getByTestId("demo-own-address-switch-confirm").click();
  await expect(own).toHaveAttribute("aria-checked", "true");
  await expect(made.getByTestId("demo-own-address-link")).toHaveAttribute("href", new RegExp(`^https://${address}\\.`));
  await own.click();
  await expect(made.getByTestId("demo-own-address-switch-dialog")).toContainText("stops working at once");
  await made.getByTestId("demo-own-address-switch-confirm").click();
  await expect(own).toHaveAttribute("aria-checked", "false");
  await expect(made.getByTestId("demo-own-address-link")).toHaveCount(0);

  // Its page has the copied menu's shop, and leads back to the demo shops.
  await made.getByRole("link").first().click();
  await expect(page.getByRole("heading", { name: `Demo Test ${stamp}` })).toBeVisible();
  await expect(page.getByTestId("shop-status")).toHaveText("Demo");
  const shopId = (await page.locator("dt", { hasText: /^Id$/ }).locator("xpath=following-sibling::dd").textContent())!.trim();
  await page.getByRole("main").getByRole("link", { name: "Demo shops" }).click();

  // Open as owner works for a demo as for any shop: a one-time link to the dashboard's support page.
  await made.getByTestId("open-support").click();
  await made.getByTestId("open-support-confirm").click();
  await expect(made.getByTestId("shown-open")).toHaveAttribute("href", new RegExp(`^${dashboard}/support#[0-9a-f]+$`));
  await made.getByRole("button", { name: "Not now" }).click();

  // Removed from its small menu after a confirm, it is gone.
  await expect(page.getByTestId("remove-demo")).toHaveCount(0);
  await made.getByTestId("more").click();
  await made.getByTestId("remove-demo").click();
  await expect(made.getByTestId("remove-demo-dialog")).toContainText("cannot be undone");
  await expect(made.getByTestId("remove-demo-dialog")).not.toContainText("built-in demo");
  await made.getByTestId("remove-demo-confirm").click();
  await expect(made).toHaveCount(0);
  await expect(demoRow("demo")).toHaveCount(1);

  // All of it is on the activity log, with who did it.
  await page.getByRole("link", { name: "Activity" }).click();
  const entry = (action: string, about: string) => page.locator(`[data-testid="activity-entry"][data-action="${action}"]`).filter({ hasText: about }).first();
  for (const action of ["created_demo", "demo_subdomain", "opened_support", "removed_demo"]) await expect(entry(action, shopId)).toContainText("admin@slashie.app");
  await expect(entry("created_demo", shopId)).toContainText("Made a demo shop");
  await expect(entry("demo_subdomain", shopId)).toContainText("Switched a demo's own address");
});

test("Dan makes a test shop from a demo on Dan Pro, it is marked Test and left out of the counts, and Dan removes it for good after typing its address name (DAN-160)", async ({ page }) => {
  test.skip(!on, "Set DAN_E2E_ADMIN=1 with a cloud and the stand-in for Google (see the comment above).");
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signIn(page, "admin@slashie.app");
  await signedIn(page);

  // A new test shop, copied from Mill Lane Café (a cafe), on Dan Pro, for an owner who gets a choose-a-password link.
  const stamp = Date.now().toString(36);
  const address = `e2e-test-${stamp}`;
  await page.getByRole("link", { name: "Shops", exact: true }).click();
  await page.getByTestId("make-test-shop").click();
  const form = page.getByTestId("new-test-shop");
  const make = page.getByTestId("make-test-shop-confirm");
  await expect(make).toBeDisabled();
  await form.getByTestId("test-shop-addressName").fill(address);
  await form.getByTestId("test-shop-from").selectOption("mill-lane");
  await form.getByTestId("test-shop-name").fill(`Test Cafe ${stamp}`);
  await form.getByTestId("test-shop-plan").selectOption("PRO");
  await form.getByTestId("test-shop-ownerEmail").fill("not an email");
  await expect(make).toBeDisabled();
  await form.getByTestId("test-shop-ownerEmail").fill(`mock+${address}@e2e.example`);
  await make.click();
  await expect(page.getByRole("dialog", { name: `Test Cafe ${stamp} is made` })).toContainText(`It is at ${address}.`);
  expect(await page.getByTestId("shown-value").inputValue()).toMatch(/\/reset#[0-9a-f]{64}$/);
  await expect(page.getByTestId("email-status")).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();

  // In the shop list, marked Test, on Dan Pro; the platform's figures leave it out.
  await expect(page.getByTestId("platform-usage")).toContainText("Demo and test shops are left out.");
  await page.getByTestId("shop-search").fill(address);
  const row = page.locator(`[data-testid="shop-row"][data-shop="${address}"]`);
  await expect(row.getByTestId("shop-row-test")).toHaveText("Test");
  await expect(row.getByTestId("shop-row-plan")).toHaveText("Dan Pro");

  // Its page: Test, Dan Pro, its owner.
  await row.getByRole("link").first().click();
  await expect(page.getByRole("heading", { name: `Test Cafe ${stamp}` })).toBeVisible();
  await expect(page.getByTestId("shop-test")).toHaveText("Test");
  await expect(page.getByTestId("shop-plan")).toHaveText("Dan Pro");
  await expect(page.getByTestId("shop-details")).toContainText(`mock+${address}@e2e.example`);
  const shopId = (await page.locator("dt", { hasText: /^Id$/ }).locator("xpath=following-sibling::dd").textContent())!.trim();

  // Remove for good, in the More menu: the confirm stays off until the address name is typed (any case).
  await expect(page.getByTestId("remove-shop")).toHaveCount(0);
  await page.getByTestId("more").click();
  await page.getByTestId("remove-shop").click();
  const dialog = page.getByTestId("remove-shop-dialog");
  await expect(dialog).toContainText("cannot be undone");
  await expect(dialog).toContainText("terms acceptances stay");
  await expect(page.getByTestId("remove-shop-confirm")).toBeDisabled();
  await page.getByTestId("remove-shop-typed").fill("not-it");
  await expect(page.getByTestId("remove-shop-confirm")).toBeDisabled();
  await page.getByTestId("remove-shop-typed").fill(address.toUpperCase());
  await expect(page.getByTestId("remove-shop-confirm")).toBeEnabled();
  await page.getByTestId("remove-shop-confirm").click();
  await expect(page).toHaveURL(/\/shops$/);
  await page.getByTestId("shop-search").fill(address);
  await noneMatch(page, address);

  // A demo has no Remove for good, so no More menu: it is removed on the Demo shops page.
  await page.goto("/shops/demo");
  await expect(page.getByTestId("shop-status")).toHaveText("Demo");
  await expect(page.getByTestId("more")).toHaveCount(0);

  // Both are on the activity log, with who did it.
  await page.getByRole("link", { name: "Activity" }).click();
  const entry = (action: string) => page.locator(`[data-testid="activity-entry"][data-action="${action}"]`).filter({ hasText: shopId }).first();
  await expect(entry("made_test_shop")).toContainText("Made a test shop");
  await expect(entry("made_test_shop")).toContainText("admin@slashie.app");
  await expect(entry("removed_shop")).toContainText("Removed a shop for good");
  await expect(entry("removed_shop")).toContainText(address);
});

test("Dan makes an AI key; an assistant removes a built-in demo through the admin MCP; Dan makes it again and revokes the key, and it is all recorded (DAN-116)", async ({ page, request }) => {
  test.skip(!on, "Set DAN_E2E_ADMIN=1 with a cloud and the stand-in for Google (README).");
  test.setTimeout(120_000);
  await signIn(page, "admin@slashie.app");

  // A key, shown once, listed by its name and last 4 characters only.
  await page.getByRole("link", { name: "AI keys" }).click();
  await expect(page.getByTestId("mcp-url")).toHaveText(`${cloud}/mcp`);
  const name = `E2E key ${Date.now().toString(36)}`;
  await page.getByTestId("make-ai-key").click();
  await expect(page.getByTestId("make-ai-key-confirm")).toBeDisabled();
  await page.getByTestId("ai-key-name").fill(name);
  await page.getByTestId("make-ai-key-confirm").click();
  const dialog = page.getByTestId("make-ai-key-dialog");
  const key = await dialog.getByTestId("shown-value").inputValue();
  expect(key).toMatch(/^dan_ak_[0-9a-f]{64}$/);
  await dialog.getByRole("button", { name: "Done" }).click();
  const row = page.locator('[data-testid="ai-key-row"]').filter({ hasText: name });
  await expect(row).toContainText(`…${key.slice(-4)}`);
  await expect(row).not.toContainText(key);
  await expect(row.getByTestId("ai-key-last-used")).toHaveText("Never");

  // The assistant, with the key: no Origin, as from Claude Code.
  const mcp = (message: object) =>
    request.post(`${cloud}/mcp`, {
      headers: { "x-dan-admin-key": key, "content-type": "application/json", accept: "application/json, text/event-stream" },
      data: message,
    });
  const started = await mcp({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "e2e", version: "1" } } });
  expect(started.status()).toBe(200);
  expect((await started.json()).result.serverInfo.name).toBe("dan-admin");
  const removed = await mcp({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "remove_demo_shop", arguments: { shop: "the-oak-room" } } });
  expect((await removed.json()).result.isError, await removed.text()).toBe(false);

  // Dan makes it again from the Demo shops page.
  await page.getByRole("link", { name: "Demo shops" }).click();
  const remake = page.getByTestId("remake-demos");
  await expect(remake).toContainText("The Oak Room (the-oak-room)");
  await remake.getByTestId("remake-demos-button").click();
  await page.getByTestId("remake-demos-button-confirm").click();
  await expect(page.locator('[data-testid="demo-row"][data-shop="the-oak-room"]')).toHaveCount(1);
  await expect(remake).toHaveCount(0);

  // Revoked: the next request is refused, and the page says when it was last used.
  await page.getByRole("link", { name: "AI keys" }).click();
  await expect(row.getByTestId("ai-key-last-used")).not.toHaveText("Never");
  await row.getByTestId("revoke-ai-key").click();
  await page.getByTestId("revoke-ai-key-confirm").click();
  await expect(row.getByTestId("ai-key-revoked")).toBeVisible();
  expect((await mcp({ jsonrpc: "2.0", id: 3, method: "ping" })).status()).toBe(401);

  // The log: the key's change under its name, Dan's under his email.
  await page.getByRole("link", { name: "Activity" }).click();
  const entry = (action: string) => page.locator(`[data-testid="activity-entry"][data-action="${action}"]`).first();
  await expect(entry("removed_demo")).toContainText(`AI key ${name}, made by admin@slashie.app`);
  await expect(entry("remade_demos")).toContainText("Made the built-in demos again");
  await expect(entry("remade_demos")).toContainText("admin@slashie.app");
  await expect(entry("made_ai_key")).toContainText(name);
  await expect(entry("revoked_ai_key")).toContainText(name);
});

test("Dan saves a menu draft in a shop from a CSV, an assistant saves one through the admin MCP, and the owner has both to publish (DAN-144)", async ({ page, request }) => {
  test.skip(!on, "Set DAN_E2E_ADMIN=1 with a cloud and the stand-in for Google (README).");
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signIn(page, "admin@slashie.app");

  // A shop of its own: invited, then joined as the dashboard does.
  const stamp = Date.now().toString(36);
  const address = `menu-draft-${stamp}`;
  await page.getByRole("link", { name: "Waiting list" }).click();
  await page.getByTestId("invite-new").click();
  await page.getByTestId("invite-email").fill(`menu-draft-${stamp}@e2e.example`);
  await page.getByTestId("invite-new-confirm").click();
  const link = await page.getByTestId("shown-value").inputValue();
  await page.getByRole("button", { name: "Done" }).click();
  const joined = await request.post(`${cloud}/graphql`, {
    headers: { origin: dashboard },
    data: {
      query: "mutation($input: JoinInput!) { join(input: $input) { token } }",
      variables: { input: { invite: link.split("#")[1], ownerName: "Mei", password: "three small words", shopName: `Menu Draft ${stamp}`, addressName: address } },
    },
  });
  const owner = ((await joined.json()) as { data?: { join?: { token?: string } } }).data?.join?.token ?? "";
  expect(owner, await joined.text()).not.toBe("");

  // The admin app: a CSV in Dan's menu columns becomes a draft. Nothing is published.
  await page.getByRole("link", { name: "Shops", exact: true }).click();
  await page.getByTestId("shop-search").fill(address);
  await page.getByTestId("shop-row").getByRole("link").click();
  await expect(page.getByRole("heading", { name: `Menu Draft ${stamp}` })).toBeVisible();
  const shopId = (await page.locator("dt", { hasText: /^Id$/ }).locator("xpath=following-sibling::dd").textContent())!.trim();
  const section = page.getByTestId("menu-draft");
  await expect(section.getByTestId("menu-draft-save")).toBeDisabled();
  const csv = ["number,name_en,name_zh,price,category_en,category_zh", "81,Egg fried rice,蛋炒飯,4.20,Rice,飯", "82,Boiled rice,白飯,2.80,Rice,飯"].join("\n");
  await section.getByTestId("menu-draft-csv").setInputFiles({ name: "menu.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await section.getByTestId("menu-draft-save").click();
  await expect(section.getByTestId("menu-draft-saved")).toHaveText(
    "Saved a menu draft with 2 items (0 still need a price, 0 to check). Nothing was published. The owner publishes it on the Menu page.",
  );

  // An assistant with an AI key: a menu it read, with a price that was not printed.
  await page.getByRole("link", { name: "AI keys" }).click();
  const name = `Menu key ${stamp}`;
  await page.getByTestId("make-ai-key").click();
  await page.getByTestId("ai-key-name").fill(name);
  await page.getByTestId("make-ai-key-confirm").click();
  const key = await page.getByTestId("make-ai-key-dialog").getByTestId("shown-value").inputValue();
  await page.getByTestId("make-ai-key-dialog").getByRole("button", { name: "Done" }).click();
  const drafted = await request.post(`${cloud}/mcp`, {
    headers: { "x-dan-admin-key": key, "content-type": "application/json", accept: "application/json, text/event-stream" },
    data: {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "draft_shop_menu",
        arguments: {
          shop: address,
          sourceName: "Specials board photo",
          categories: [{ nameEn: "Chef's specials", nameZh: "廚師推介", items: [{ number: 300, nameEn: "Salt and pepper squid", nameZh: "椒鹽魷魚", pricePence: null, confidence: 0.6, allergens: ["molluscs"] }] }],
        },
      },
    },
  });
  const result = ((await drafted.json()) as { result: { isError: boolean; structuredContent: { items: number; pricesMissing: number; toCheck: number } } }).result;
  expect(result.isError, JSON.stringify(result)).toBe(false);
  expect(result.structuredContent).toMatchObject({ items: 1, pricesMissing: 1, toCheck: 1 });

  // The owner has both drafts to check and publish; the menu is as it was.
  const owners = await request.post(`${cloud}/graphql`, {
    headers: { origin: dashboard, authorization: `Bearer ${owner}` },
    data: { query: "{ menuImports { origin status sourceName items { nameEn } } catalog { items { nameEn } } }" },
  });
  const seen = (await owners.json()) as { data: { menuImports: { origin: string; status: string; sourceName: string }[]; catalog: { items: { nameEn: string }[] } } };
  expect(seen.data.menuImports.map((draft) => [draft.origin, draft.status, draft.sourceName]).sort()).toEqual([
    ["dan", "draft", "Specials board photo"],
    ["dan", "draft", "menu.csv"],
  ]);
  expect(seen.data.catalog.items.map((item) => item.nameEn)).not.toContain("Salt and pepper squid");

  // Revoked, and both are in Dan's log: his under his email, the key's under its name.
  await page.getByRole("link", { name: "AI keys" }).click();
  const row = page.locator('[data-testid="ai-key-row"]').filter({ hasText: name });
  await row.getByTestId("revoke-ai-key").click();
  await page.getByTestId("revoke-ai-key-confirm").click();
  await expect(row.getByTestId("ai-key-revoked")).toBeVisible();
  await page.getByRole("link", { name: "Activity" }).click();
  const drafts = page.locator('[data-testid="activity-entry"][data-action="menu_draft"]').filter({ hasText: shopId });
  await expect(drafts).toHaveCount(2);
  await expect(drafts.filter({ hasText: "admin@slashie.app" }).first()).toContainText("Saved a menu draft");
  await expect(drafts.filter({ hasText: `AI key ${name}, made by admin@slashie.app` })).toHaveCount(1);
});

test("Dan connects an owner's ready domain, refuses one with a reason, and clears one the owner removed, and it is all recorded (DAN-123)", async ({ page, request }) => {
  test.skip(!on || !process.env.DAN_E2E_DNS, "Set DAN_E2E_ADMIN=1 and DAN_E2E_DNS=http://127.0.0.1:9150 with a cloud on the stand-in DNS (README).");
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signIn(page, "admin@slashie.app");
  await signedIn(page);
  const adminToken = await page.evaluate(() => (JSON.parse(localStorage.getItem("dan.admin.session") ?? "{}") as { token: string }).token);
  const ask = async (token: string, origin: string, query: string, variables: Record<string, unknown> = {}) => {
    const answer = await request.post(`${cloud}/graphql`, { headers: { origin, authorization: `Bearer ${token}` }, data: { query, variables } });
    const body = (await answer.json()) as { data?: Record<string, unknown>; errors?: unknown };
    expect(body.errors, JSON.stringify(body.errors)).toBeUndefined();
    return body.data!;
  };
  const asAdmin = (query: string, variables?: Record<string, unknown>) => ask(adminToken, "http://localhost:3010", query, variables);

  // A shop on Dan Pro, whose owner adds three domains of theirs.
  const stamp = Date.now().toString(36);
  const invited = (await asAdmin("mutation($e: String!) { invite(email: $e) { link } }", { e: `domains-${stamp}@e2e.example` })).invite as { link: string };
  const joined = await request.post(`${cloud}/graphql`, {
    headers: { origin: dashboard },
    data: {
      query: "mutation($input: JoinInput!) { join(input: $input) { token } }",
      variables: { input: { invite: invited.link.split("#")[1], ownerName: "Pat", password: "three small words", shopName: `Domains ${stamp}`, addressName: `domains-${stamp}` } },
    },
  });
  const ownerToken = ((await joined.json()) as { data: { join: { token: string } } }).data.join.token;
  const shop = (await asAdmin("query($id: String!) { shop(id: $id) { id } }", { id: `domains-${stamp}` })).shop as { id: string };
  await asAdmin('mutation($s: String!) { setPlan(shop: $s, plan: PRO) { plan } }', { s: shop.id });

  // Their DNS, at the stand-in: Cloudflare runs the domain; order. points at Vercel, menu. and www. at nothing yet.
  const zone = `dragon-${stamp}.co.uk`;
  const dns = process.env.DAN_E2E_DNS!;
  const set = (name: string, type: string, data: string) => request.post(`${dns}/records`, { data: { name, type, answer: [{ name, type, data }] } });
  await set(zone, "NS", "dina.ns.cloudflare.com.");
  await set(`order.${zone}`, "CNAME", "b9873fdfead3f38d.vercel-dns-017.com.");
  const asOwner = (query: string, variables?: Record<string, unknown>) => ask(ownerToken, dashboard, query, variables);
  for (const name of ["order", "menu", "www"]) await asOwner("mutation($d: String!) { addOwnDomain(domain: $d) { maxDomains } }", { d: `${name}.${zone}` });

  // The page: ready first, with the record and the DNS company; waiting ones say what the check found.
  await page.getByRole("link", { name: "Own domains" }).click();
  await expect(page.getByRole("heading", { name: "Own domains" })).toBeVisible();
  await expect(page.getByTestId("vercel-steps")).toContainText("Valid Configuration");
  const card = (name: string) => page.locator(`[data-testid="domain-request"][data-domain="${name}.${zone}"]`);
  await expect(card("order").getByTestId("domain-status")).toHaveText("Ready to connect");
  await expect(card("order").getByTestId("domain-record")).toHaveText("CNAME order b9873fdfead3f38d.vercel-dns-017.com");
  await expect(card("order")).toContainText("Cloudflare");
  await expect(card("order")).toContainText(`Domains ${stamp}`);
  await expect(card("menu").getByTestId("domain-status")).toHaveText("Waiting for DNS");
  await expect(card("menu").getByTestId("domain-found")).toContainText("No record yet.");
  const shown = await page.getByTestId("domain-request").evaluateAll((cards) => cards.map((c) => c.getAttribute("data-domain")));
  expect(shown.indexOf(`order.${zone}`)).toBeLessThan(shown.indexOf(`menu.${zone}`));

  // Connect on a waiting one warns first; on the ready one it connects at once.
  await card("menu").getByTestId("connect-domain").click();
  await expect(card("menu").getByTestId("connect-waiting")).toContainText("has not seen the record");
  await card("menu").getByRole("button", { name: "Cancel" }).click();

  // Overview has it too, by name or among the others ready (DAN-226).
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  const ready = page.locator('[data-testid="waiting-for"][data-what="ready"]');
  await expect(ready).toContainText("ready to connect");
  await ready.getByRole("link", { name: "Connect" }).click();
  await card("order").getByTestId("connect-domain").click();
  await expect(card("order").getByTestId("connect-domain-dialog")).toContainText("Settings, Domains");
  await card("order").getByTestId("connect-domain-confirm").click();
  await expect(card("order")).toHaveCount(0);
  const addresses = (await asOwner("{ addresses { domains requests { domain } } }")).addresses as { domains: string[]; requests: { domain: string }[] };
  expect(addresses.domains).toContain(`https://order.${zone}`);
  expect(addresses.requests.map((r) => r.domain)).not.toContain(`order.${zone}`);

  // Refuse needs a reason, which the owner then reads.
  await card("www").getByTestId("refuse-domain").click();
  await card("www").getByTestId("refuse-domain-confirm").click();
  await expect(card("www").getByTestId("problem")).toHaveText("Give a reason the owner can read.");
  await card("www").getByTestId("refuse-reason").fill("This domain belongs to another business.");
  await card("www").getByTestId("refuse-domain-confirm").click();
  await expect(card("www").getByTestId("domain-status")).toHaveText("Refused");
  await expect(card("www").getByTestId("domain-reason")).toHaveText("This domain belongs to another business.");
  const refused = (await asOwner("{ addresses { requests { domain status reason } } }")).addresses as { requests: { domain: string; status: string; reason: string | null }[] };
  expect(refused.requests.find((r) => r.domain === `www.${zone}`)).toMatchObject({ status: "refused", reason: "This domain belongs to another business." });

  // The owner removes the connected one: it stops at once, and waits here for Dan to take it out of Vercel.
  await asOwner("mutation($d: String!) { removeOwnDomain(domain: $d) { domains } }", { d: `order.${zone}` });
  await page.reload();
  await expect(card("order").getByTestId("domain-status")).toHaveText("Removed");
  await card("order").getByTestId("clear-domain").click();
  await expect(card("order").getByTestId("clear-domain-dialog")).toContainText("stopped working in Dan at once");
  await card("order").getByTestId("clear-domain-confirm").click();
  await expect(card("order")).toHaveCount(0);

  // The log, under Dan's email, with the domain.
  await page.getByRole("link", { name: "Activity" }).click();
  const entry = (action: string) => page.locator(`[data-testid="activity-entry"][data-action="${action}"]`).filter({ hasText: zone }).first();
  await expect(entry("approved_domain")).toContainText("Connected an own domain");
  await expect(entry("refused_domain")).toContainText("This domain belongs to another business.");
  await expect(entry("cleared_domain")).toContainText("Took a removed domain out of Vercel");
  for (const action of ["approved_domain", "refused_domain", "cleared_domain"]) await expect(entry(action)).toContainText("admin@slashie.app");
});

test("Dan stays signed in across tabs and after closing them, a sign-in from before is kept, and Sign out everywhere ends them all in every tab (DAN-124)", async ({ page, context }) => {
  test.skip(!on, "Set DAN_E2E_ADMIN=1 with a cloud and the stand-in for Google (see the comment above).");
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signIn(page, "admin@slashie.app");
  await signedIn(page);
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem("dan.admin.session") ?? "null") as { token: string; endsAt: string } | null);
  const session = await stored();
  const days = (Date.parse(session!.endsAt) - Date.now()) / 86_400_000;
  expect(days).toBeGreaterThan(29.9);
  expect(days).toBeLessThan(30.1);

  // A new tab is signed in, and still is once the first one closes.
  const other = await context.newPage();
  await other.goto("/shops");
  await signedIn(other);
  await page.close();
  await other.reload();
  await signedIn(other);

  // A sign-in the old version kept for one tab is moved into the browser's storage, so nobody is signed out by the update.
  const first = await context.newPage();
  await first.goto("/");
  await signedIn(first);
  const live = await first.evaluate(() => localStorage.getItem("dan.admin.session"));
  await first.evaluate((raw) => {
    localStorage.clear();
    sessionStorage.setItem("dan.admin.session", raw ?? "");
  }, live);
  await first.reload();
  await signedIn(first);
  expect(await first.evaluate(() => [sessionStorage.getItem("dan.admin.session"), localStorage.getItem("dan.admin.session") !== null])).toEqual([null, true]);
  await other.reload();
  await signedIn(other);

  // Sign out everywhere asks first, then every tab is signed out (signing out in one tab signs out the others) and the token no longer works.
  const token = (JSON.parse(live ?? "{}") as { token: string }).token;
  await expect(first.getByTestId("sign-out-everywhere")).toHaveCount(0);
  await first.getByTestId("account").click();
  await first.getByTestId("sign-out-everywhere").click();
  await expect(first.getByTestId("sign-out-everywhere-dialog")).toContainText("Every admin sign-in for admin@slashie.app ends");
  await first.getByTestId("sign-out-everywhere-confirm").click();
  await expect(first.getByTestId("stand-in-sign-in")).toBeVisible();
  await expect(other.getByTestId("stand-in-sign-in")).toBeVisible();
  await expect(first.getByTestId("stay-signed-in")).toHaveText("You stay signed in on this browser until 30 days after you last use it. On a shared computer, sign out when you finish.");
  const me = await first.request.post(`${cloud}/graphql`, { headers: { origin: "http://localhost:3010", authorization: `Bearer ${token}` }, data: { query: "{ me { email } }" } });
  expect(((await me.json()) as { errors?: { extensions?: { code?: string } }[] }).errors?.[0]?.extensions?.code).toBe("unauthorized");

  // It is recorded.
  await signIn(first, "admin@slashie.app");
  await first.getByRole("link", { name: "Activity" }).click();
  await expect(first.getByText("Signed out everywhere").first()).toBeVisible();
});

test.describe("the pages themselves", () => {
  // One sign-in for them all: the cloud takes ten in five minutes from one address.
  let session = "";
  test.beforeEach(async ({ page }) => {
    test.skip(!on, "Set DAN_E2E_ADMIN=1 with a cloud and the stand-in for Google (see the comment above).");
    await page.setViewportSize({ width: 1280, height: 900 });
    if (session) {
      await page.addInitScript((kept) => localStorage.setItem("dan.admin.session", kept), session);
      return;
    }
    await signIn(page, "admin@slashie.app");
    await signedIn(page);
    session = await page.evaluate(() => localStorage.getItem("dan.admin.session") ?? "");
  });

  test("Overview says what is waiting for Dan first, a service that is down before the rest, and says so when nothing is (DAN-226)", async ({ page }) => {
    // The cloud's own answer, with what is waiting changed: these states cannot all be made on one cloud.
    type Answer = { data: { overview: { services: { name: string; state: string; detail: string }[] }; waitlist: unknown[]; domainRequests: unknown[] } };
    let change: (answer: Answer) => void = () => undefined;
    await page.route(`${cloud}/graphql`, async (route) => {
      if (!route.request().postData()?.includes("overview")) return route.fallback();
      const response = await route.fetch();
      const answer = (await response.json()) as Answer;
      change(answer);
      await route.fulfill({ response, json: answer });
    });
    const working = (answer: Answer) => answer.data.overview.services.forEach((service) => (service.state = "ok"));

    change = (answer) => {
      working(answer);
      answer.data.waitlist = [];
      answer.data.domainRequests = [];
    };
    await page.goto("/");
    await expect(page.getByTestId("waiting-words")).toHaveText("Nothing is waiting for you.");
    await expect(page.getByTestId("nothing-waiting")).toBeVisible();
    await expect(page.getByTestId("services")).toContainText("are working.");
    await expect(page.locator('[data-testid="service"]').first()).toBeHidden();

    change = (answer) => {
      working(answer);
      Object.assign(answer.data.overview.services[1], { state: "down", detail: "It does not answer." });
      answer.data.waitlist = [
        { email: "mei@lotus.example", askedAt: new Date(Date.now() - 3 * 3_600_000).toISOString(), invitedAt: null, shopId: null },
        { email: "invited@lotus.example", askedAt: new Date().toISOString(), invitedAt: new Date().toISOString(), shopId: null },
      ];
      answer.data.domainRequests = [{ domain: "order.lotus.example", shopName: "Lotus House", status: "ready" }];
    };
    await page.reload();
    await expect(page.getByTestId("waiting-words")).toHaveText("3 things are waiting for you.");
    const lines = page.getByTestId("waiting-for");
    await expect(lines).toHaveCount(3);
    await expect(lines.nth(0)).toContainText("is down");
    await expect(lines.nth(0)).toContainText("It does not answer.");
    await expect(lines.nth(1)).toContainText("order.lotus.example is ready to connect");
    await expect(lines.nth(2)).toContainText("1 person asked to join");
    await expect(lines.nth(2)).toContainText("mei@lotus.example asked 3 h ago.");
    // Something is down, so the services are open under it.
    await expect(page.locator('[data-testid="service"][data-state="down"]')).toBeVisible();
  });

  test("each tab is named after its page, and a phone has one row with a Menu button and nothing wider than its screen (DAN-226)", async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const menu = page.getByTestId("menu");
    await expect(menu).toBeVisible();
    await expect(page.getByTestId("account")).toBeHidden();
    await expect(page.getByRole("navigation", { name: "Admin" })).toHaveCount(0);
    expect((await page.getByRole("banner").boundingBox())!.height).toBeLessThan(70);

    const pages = [
      ["Shops", "/shops"],
      ["Demo shops", "/demos"],
      ["Own domains", "/domains"],
      ["Waiting list", "/waitlist"],
      ["Terms", "/terms"],
      ["Activity", "/activity"],
      ["AI keys", "/ai-keys"],
      ["Overview", "/"],
    ];
    const fits = async () => {
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByText("Loading…")).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), page.url()).toBeLessThanOrEqual(0);
    };
    for (const [name, path] of pages) {
      await menu.click();
      await page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(page).toHaveTitle(`${name} · Dan admin`);
      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
      // Chosen, the menu is closed again.
      await expect(menu).toHaveAttribute("aria-expanded", "false");
      await fits();
    }
    await page.goto("/shops/pearl-party");
    await expect(page).toHaveTitle("pearl-party · Dan admin");
    await expect(page.getByTestId("shop-status")).toBeVisible();
    await fits();

    // Escape closes the menu and gives the button back to the keyboard. Sign out everywhere is inside, and still asks.
    await menu.press("Enter");
    await expect(page.getByTestId("signed-in-as")).toHaveText("admin@slashie.app");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("signed-in-as")).toHaveCount(0);
    await expect(menu).toBeFocused();
    await menu.click();
    await page.getByTestId("sign-out-everywhere").click();
    await expect(page.getByTestId("sign-out-everywhere-dialog")).toBeVisible();
    await page.getByRole("button", { name: "Keep as it is" }).click();
    await expect(menu).toBeVisible();
  });
});
