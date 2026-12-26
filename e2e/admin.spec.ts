import { readFile } from "node:fs/promises";
import type { Locator, Page } from "@playwright/test";
import { aMoment, change, cloud, dashboard, EMAIL, expect, joinWith, logged, OFF, on, putOnSale, question, said, saysWhoRunsIt, sayYes, sendTheForm, stampOf, test } from "./dan";

/* What Dan does in the admin app, one job after the other, as a real cloud lets him (DAN-46). Each test makes the shops and people it needs. */

test.skip(!on, OFF);
test.beforeEach(async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 1440, height: 900 });
});

const JOIN_LINK = /\/join#[0-9a-f]{64}$/;
const RESET_LINK = /\/reset#[0-9a-f]{64}$/;
const SUPPORT_LINK = new RegExp(`^${dashboard}/support#[0-9a-f]+$`);

/** What a question shows only once. It is copied, and then the question is closed. */
async function takeIt(page: Page): Promise<string> {
  const value = await page.getByTestId("shown-value").inputValue();
  const copy = page.getByTestId("shown-copy");
  await aMoment(page);
  await copy.click();
  await expect(copy).toContainText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(value);
  await page.getByTestId("shown-close").click();
  await expect(page.getByTestId("shown-value")).toHaveCount(0);
  return value;
}

/** A row of the menu behind a round button with three dots. */
async function fromMore(page: Page, name: string, row: string, within: Page | Locator = page) {
  const menu = page.getByTestId("more-menu");
  await aMoment(page);
  await within.getByRole("button", { name: `More for ${name}`, exact: true }).click();
  await menu.getByTestId(row).click();
}

/** The newest line about one shop. */
const loggedOf = (page: Page, action: string, shopId: string) => page.locator(`[data-testid="activity-entry"][data-action="${action}"][data-shop="${shopId}"]`).first();

/** The admin MCP, asked as Claude Code asks it: with the key, and with no Origin. */
const asAssistant = (page: Page, key: string) => (message: object) =>
  page.request.post(`${cloud}/mcp`, {
    headers: { "x-dan-admin-key": key, "content-type": "application/json", accept: "application/json, text/event-stream" },
    data: { jsonrpc: "2.0", ...message },
  });

/* ---- The way in ---- */

test("Dan invites somebody, sends the invite again, and only the newest link makes a shop", async ({ page, request }) => {
  const stamp = stampOf();
  const [email, address] = [`invited-${stamp}@e2e.example`, `invited-${stamp}`];
  await page.goto("/people");
  await page.getByTestId("invite-new").click();
  await sayYes(page, "invite-new");
  await expect(question(page, "invite-new")).toContainText("Give the whole email.");
  await page.getByTestId("invite-email").fill(email);
  await sayYes(page, "invite-new");
  // No mail leaves this cloud, so the link is there to send by hand.
  await expect(question(page, "invite-new")).toContainText(`Invite for ${email}`);
  await expect(page.getByTestId("email-status")).toHaveAttribute("data-email-status", "not_configured");
  const first = await takeIt(page);
  expect(first).toMatch(JOIN_LINK);

  // They are on the list now. A new invite says what becomes of the one before.
  await page.getByRole("searchbox").fill(email);
  await page.getByRole("link", { name: email }).click();
  await expect(page).toHaveTitle("A person · Dan admin");
  expect(page.url()).not.toContain("invited-");
  await page.getByTestId("invite").click();
  await expect(question(page, "invite")).toContainText("The earlier link stops working.");
  await sayYes(page, "invite");
  const second = await takeIt(page);
  expect(second).toMatch(JOIN_LINK);
  expect(second).not.toBe(first);

  expect(await joinWith(request, first, `Too Late ${stamp}`, `late-${stamp}`)).toEqual({ token: null, code: "link_invalid" });
  expect((await joinWith(request, second, `Invited ${stamp}`, address)).token).toBeTruthy();

  // They have joined, and lead to their shop. No other invite can be made for them.
  await page.reload();
  await expect(page.getByTestId("person-way")).toContainText("Has a shop");
  await expect(page.getByTestId("invite")).toHaveCount(0);
  await page.getByTestId("person-way").getByRole("link", { name: `Invited ${stamp}` }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Invited ${stamp}` })).toBeVisible();
  await expect(page.getByTestId("shop-details")).toContainText(email);

  await page.goto("/activity");
  await expect(logged(page, "invited", email)).toContainText(EMAIL);
});

test("what somebody wrote is plain text with the newest first, and they are in the number of the Inbox until they are invited (DAN-226, DAN-238)", async ({ page, request }) => {
  const stamp = stampOf();
  const email = `asked-${stamp}@e2e.example`;
  await sendTheForm(request, email, {
    shopName: "Lotus House 蓮花小館",
    shopType: "Takeaway",
    pos: "An old till",
    services: ["Collection", "Table bookings"],
    heardFrom: "Facebook",
    message: "We have 80 dishes.\nSee https://lotus.example <b>today</b>",
  });
  await sendTheForm(request, email, { message: "And one more thing." });

  // Home, the menu and the Inbox say the same number.
  const numberOf = async () => Number.parseInt((await page.getByTestId("waiting-words").textContent()) ?? "", 10) || 0;
  await page.goto("/");
  await expect(page.getByTestId("waiting-words")).toBeAttached();
  const before = await numberOf();
  expect(before).toBeGreaterThan(0);
  await expect(page.locator(".menu").getByRole("link", { name: new RegExp(`^Inbox\\b.*\\b${before} waiting$`) })).toBeVisible();
  await page.locator(".menu").getByRole("link", { name: /^Inbox/ }).click();
  await expect(page.getByTestId("inbox-sum")).toContainText(new RegExp(`^${before} waiting`));

  const row = page.getByTestId("waitlist-asked").locator(`[data-testid="waiting"][data-email="${email}"]`);
  await row.getByRole("link").click();
  const open = page.locator(`[data-testid="join-request"][data-email="${email}"]`);
  await expect(open.getByRole("heading", { level: 2, name: "Lotus House 蓮花小館" })).toBeVisible();
  const answers = open.getByTestId("answers");
  await expect(answers).toHaveCount(2);
  await expect(answers.nth(0)).toContainText("And one more thing.");
  await expect(answers.nth(0)).not.toContainText("Till or POS");
  await expect(answers.nth(1)).toBeHidden();
  await open.getByText("What they wrote before that").click();
  for (const words of ["Lotus House 蓮花小館, Takeaway", "An old till", "Collection, Table bookings", "Facebook", "See https://lotus.example <b>today</b>"]) await expect(answers.nth(1)).toContainText(words);
  await expect(answers.getByRole("link")).toHaveCount(0);

  await page.getByTestId("invite").click();
  await expect(question(page, "invite")).toContainText(`Invite ${email}?`);
  await sayYes(page, "invite");
  expect(await takeIt(page)).toMatch(JOIN_LINK);

  // Done, it leaves the list at once, and it is somebody else's turn now.
  await expect(row).toHaveCount(0);
  await expect(open).toHaveCount(0);
  await expect(page.locator(".menu").getByTestId("waiting-number")).toHaveCount(before > 1 ? 1 : 0);
  await page.getByTestId("show").click();
  await page.getByRole("menuitemradio", { name: "Their turn" }).click();
  await expect(page.getByTestId("waitlist-invited").locator(`[data-email="${email}"]`)).toBeVisible();
  await page.goto("/");
  await expect(page.getByTestId("waiting-words")).toHaveText(before === 1 ? "Nothing is waiting for you." : new RegExp(`^${before - 1} thing`));
});

test("Dan takes somebody off the list: their entry and their invite go, and the log no longer says who it was (DAN-250)", async ({ page, request, asDan }) => {
  const stamp = stampOf();
  const email = `off-${stamp}@e2e.example`;
  await sendTheForm(request, email, { message: `Please forget me, ${stamp}.` });
  const { invite } = await asDan<{ invite: { link: string } }>("mutation($e: String!) { invite(email: $e) { link } }", { e: email });

  await page.goto("/inbox?show=theirs&tab=requests");
  await page.locator(`[data-testid="waiting"][data-email="${email}"]`).getByRole("link").click();
  await fromMore(page, email, "take-off");
  await expect(question(page, "take-off")).toContainText("An invite they have not used stops working.");
  await sayYes(page, "take-off");
  await expect(said(page)).toContainText(`${email} is off the list.`);
  await expect(page.locator(`[data-email="${email}"]`)).toHaveCount(0);

  expect((await joinWith(request, invite.link, `Off ${stamp}`, `off-${stamp}`)).code).toBe("link_invalid");
  const { waitlist } = await asDan<{ waitlist: { email: string }[] }>("{ waitlist { email } }");
  expect(waitlist.map((entry) => entry.email)).not.toContain(email);
  await page.goto("/activity");
  await expect(logged(page, "removed_from_waitlist", EMAIL)).toContainText("Took somebody off the waiting list");
  await expect(page.getByText(email)).toHaveCount(0);
});

/* ---- A shop ---- */

test("Dan finds a shop, opens it as its owner, and suspends and restores it, which is all recorded", async ({ page, join, asked }) => {
  const stamp = stampOf();
  const shop = await join(`Admin Test ${stamp}`, `admin-test-${stamp}`);
  await putOnSale(shop);
  await saysWhoRunsIt(shop);
  await page.goto("/shops");
  await page.getByTestId("shop-search").fill(shop.address);
  const row = page.getByTestId("shop-row");
  await expect(row).toHaveCount(1);
  await expect(row).toHaveAttribute("data-shop", shop.address);
  // It says why it was found, when that is not to be seen in the row.
  await page.getByTestId("shop-search").fill(shop.email);
  await expect(row).toContainText(shop.email);
  await row.getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1, name: shop.name })).toBeVisible();
  await expect(page.getByTestId("shop-id")).toHaveText(shop.id);
  await expect(page.getByTestId("shop-status")).toHaveText("Active");
  await expect(page.getByTestId("shop-taking-orders")).toHaveText("Yes");

  // Open as owner (DAN-62): a one-time link to the dashboard's support page. It is not followed here: that is the dashboard's to test.
  await page.getByTestId("open-support").click();
  await expect(question(page, "open-support")).toContainText("Only its owner can accept terms or a deal");
  await sayYes(page, "open-support");
  await expect(page.getByTestId("shown-open")).toHaveAttribute("href", SUPPORT_LINK);
  await page.keyboard.press("Escape");
  await expect(question(page, "open-support")).toHaveCount(0);

  // What stops a shop is behind the round button, never one press away (DAN-226).
  await expect(page.getByTestId("close-shop")).toHaveCount(0);
  await fromMore(page, shop.name, "close-shop");
  await expect(question(page, "close-shop")).toContainText("you can restore it");
  await sayYes(page, "close-shop");
  await expect(page.getByTestId("shop-status")).toHaveText("Suspended");
  await expect(page.getByTestId("shop-taking-orders")).toHaveText("No, suspended");
  await expect(page.getByTestId("answer")).toHaveAttribute("data-answer", "suspended");
  await expect(page.getByTestId("answer")).toContainText(/You suspended it at \d\d:\d\d\./);
  for (const gone of ["open-support", "reset-link"]) await expect(page.getByTestId(gone)).toHaveCount(0);
  await expect(page.getByTestId("reopen-shop")).toHaveCount(1);

  // To ask a shop whether it takes orders starts it, so nothing asks a suspended one.
  const since = asked.length;
  await page.reload();
  await expect(page.getByTestId("shop-taking-orders")).toHaveText("No, suspended");
  await expect(page.getByTestId("read-at").first()).toBeVisible();
  const asks = asked.slice(since).join("\n");
  expect(asks).toContain("shop(id: $id)");
  for (const word of ["opening", "takingOrders", "uberConnected", "dashboardOpen", "waysReady", "itemsForSale"]) expect(asks).not.toContain(word);

  await page.getByTestId("reopen-shop").click();
  await sayYes(page, "reopen-shop");
  await expect(said(page)).toContainText(`${shop.name} is back.`);
  await expect(page.getByTestId("shop-status")).toHaveText("Active");
  await expect(page.getByTestId("open-support")).toBeVisible();
  await expect(page.getByTestId("reopen-shop")).toHaveCount(0);

  // Its own History and the log of everything both have it, with who did it.
  await page.getByTestId("shop-tabs").getByRole("button", { name: "History" }).click();
  for (const action of ["opened_support", "closed_shop", "reopened_shop"]) await expect(page.getByTestId("shop-history").locator(`[data-action="${action}"]`)).toContainText(EMAIL);
  await page.goto("/activity");
  for (const [action, words] of [["opened_support", "Made a support session link"], ["closed_shop", "Suspended the shop"], ["reopened_shop", "Restored the shop"]]) {
    await expect(loggedOf(page, action, shop.id)).toContainText(words);
    await expect(loggedOf(page, action, shop.id)).toContainText(shop.name);
    await expect(loggedOf(page, action, shop.id)).toContainText(EMAIL);
  }
});

test("a shop says why nobody can order there and what to tell its owner: nothing for sale, no phone number, closed, and then Yes by itself (DAN-227)", async ({ page, join }) => {
  const stamp = stampOf();
  const shop = await join(`Closed ${stamp}`, `closed-${stamp}`);
  const answer = page.getByTestId("answer");
  // Whoever has just joined has nothing to order.
  await page.goto(`/shops/${shop.address}`);
  await expect(answer).toHaveAttribute("data-answer", "not_ready");
  await expect(answer).toContainText("No. It has nothing for sale.");
  await expect(answer).toContainText("the dashboard says Not open yet");

  // No shop opens before its owner has said who runs it (DAN-312), and one that sells food not without a phone number (DAN-273).
  await putOnSale(shop);
  await page.reload();
  await expect(answer).toHaveAttribute("data-answer", "closed");
  await expect(answer).toContainText("No. It is closed, and cannot open until it has a phone number and its owner says who runs it.");
  await expect(answer).toContainText("add a phone number and say who runs the shop (Settings, Shop)");

  await saysWhoRunsIt(shop);
  await shop.asOwner("mutation { setOpen(open: false) { open } }");
  await page.reload();
  await expect(answer).toHaveAttribute("data-answer", "closed");
  await expect(answer).toContainText(/No\. It closed at \d\d:\d\d, and cannot open without a phone number\./);
  await expect(answer).toContainText("add a phone number (Settings, Shop)");

  await shop.asOwner('mutation { updateShop(patch: { phone: "020 7946 0123" }) { phone } }');
  await page.clock.install();
  await page.reload();
  await expect(answer).toHaveAttribute("data-answer", "closed");
  await expect(answer).toContainText(/No\. Its owner closed it at \d\d:\d\d\./);
  await expect(answer).toContainText("press Open the shop");
  await expect(page.getByTestId("shop-taking-orders")).toHaveText("No");
  // It is the owner's own switch: Dan has nothing to restore.
  await expect(page.getByTestId("shop-status")).toHaveText("Active");
  await expect(page.getByTestId("reopen-shop")).toHaveCount(0);

  // The owner opens it while Dan is on the phone. The page asks again by itself, every half a minute.
  await shop.asOwner("mutation { setOpen(open: true) { open } }");
  await page.clock.fastForward(31_000);
  await expect(page.getByTestId("shop-taking-orders")).toHaveText("Yes");
  await expect(answer).not.toContainText("No.");
});

test("a shop's page says who runs it, as its owner filled it in, also while it is suspended (DAN-312)", async ({ page, join, asDan }) => {
  const stamp = stampOf();
  const shop = await join(`Runs It ${stamp}`, `runs-it-${stamp}`);
  const card = page.getByTestId("shop-business");
  await page.goto(`/shops/${shop.address}`);
  await expect(card).toContainText("Its owner has not said yet.");

  await shop.asOwner("mutation($i: BusinessInput!) { saveBusiness(input: $i) { legalName } }", {
    i: {
      kind: "company",
      legalName: "Harbour Kitchen Foods Ltd",
      companyNumber: "SC123456",
      registeredIn: "scotland",
      registeredOffice: "1 Royal Mile, Edinburgh, EH1 1AA",
      businessAddress: "12 High Street, Reading, RG1 2AB",
      email: "orders@harbour.example",
      vatNumber: "123 4567 89",
      allowed: true,
    },
  });
  const says = async () => {
    for (const [name, ...words] of [
      ["Legal name", "Harbour Kitchen Foods Ltd", "Limited company"],
      ["Company number", "SC123456", "Registered in Scotland"],
      ["Registered office", "1 Royal Mile, Edinburgh, EH1 1AA"],
      ["Business address", "12 High Street, Reading, RG1 2AB"],
      ["Email for customers", "orders@harbour.example"],
      ["VAT number", "GB123456789"],
      ["May agree for it", "Pat", "said so"],
    ]) {
      const row = card.locator("dl > div").filter({ has: page.getByText(name, { exact: true }) });
      for (const word of words) await expect(row).toContainText(word);
    }
  };
  await page.reload();
  await says();

  // What the cloud could not read is not "not said yet": the card says so, and asks again when it is told to.
  let asleep = true;
  await page.route(`${cloud}/graphql`, (route) =>
    asleep && route.request().postData()?.includes("business {")
      ? route.fulfill({ json: { data: null, errors: [{ message: "Something went wrong. Try again.", extensions: { code: "internal" } }] }, headers: { "access-control-allow-origin": "*" } })
      : route.fallback(),
  );
  await page.reload();
  await expect(card).toContainText("Who runs it could not be read.");
  await expect(card).not.toContainText("has not said yet");
  asleep = false;
  await card.getByRole("button").click();
  await says();

  // Dan may have to write to them after it is suspended.
  await asDan("mutation($s: String!) { closeShop(shop: $s) }", { s: shop.id });
  await page.reload();
  await expect(page.getByTestId("shop-status")).toHaveText("Suspended");
  await says();

  // A demo has nobody behind it.
  await page.goto("/shops/demo");
  await expect(page.getByTestId("shop-details")).toBeVisible();
  await expect(card).toHaveCount(0);
});

test("Dan moves a shop up to Dan Pro and back, and gives it a deal of its own, which are recorded (DAN-109)", async ({ page, join, asDan }) => {
  const stamp = stampOf();
  const shop = await join(`Plan ${stamp}`, `plan-${stamp}`);
  await page.goto(`/shops/${shop.address}`);
  const plan = page.getByTestId("shop-plan");
  await expect(plan).toHaveText("Dan Basic");
  for (const to of ["Dan Pro", "Dan Basic"]) {
    await fromMore(page, shop.name, "change-plan");
    await expect(question(page, "change-plan")).toContainText(`Move ${shop.name} to ${to}?`);
    await sayYes(page, "change-plan");
    await expect(said(page)).toContainText(`${shop.name} is on ${to} now.`);
    await expect(plan).toHaveText(to);
  }

  // Its own deal: said in words before it is saved, and nothing until the owner accepts it.
  await fromMore(page, shop.name, "set-deal");
  const form = page.getByTestId("own-deal");
  await form.getByLabel("Percent").fill("0.4");
  await form.getByLabel("Fixed, £").fill("0.10");
  await form.getByLabel("At most, £").fill("a pound");
  await expect(page.getByTestId("own-deal-words")).toContainText("Fill in the numbers");
  await page.getByTestId("own-deal-save").click();
  await expect(form).toContainText("An amount from 0 to 50 pounds, such as 1.00.");
  await expect(form.getByLabel("At most, £")).toBeFocused();
  await form.getByLabel("At most, £").fill("1.00");
  const words = "0.4% + 10p on each order paid online, at most £1.00";
  await expect(page.getByTestId("own-deal-words")).toContainText(words);
  await page.getByTestId("own-deal-save").click();
  await expect(form).toBeHidden();
  await expect(page.getByTestId("cards")).toContainText(words);
  await expect(page.getByTestId("cards")).toContainText("Waits for the owner's yes");
  const { shop: now } = await asDan<{ shop: { cards: { ownDeal: object } } }>("query($id: String!) { shop(id: $id) { cards { ownDeal { percentBp fixedPence capPence } } } }", { id: shop.id });
  expect(now.cards.ownDeal).toEqual({ percentBp: 40, fixedPence: 10, capPence: 100 });

  await page.goto("/activity");
  await expect(loggedOf(page, "set_plan", shop.id)).toContainText(EMAIL);
  await expect(loggedOf(page, "set_deal", shop.id)).toContainText(EMAIL);
});

test("before a shop moves to Dan Basic, the box says when its cards are printed with its own address (DAN-258)", async ({ page, join, asDan, asked }) => {
  const stamp = stampOf();
  const shop = await join(`Cards ${stamp}`, `cards-${stamp}`);
  await asDan("mutation($s: String!) { setPlan(shop: $s, plan: PRO) { plan } }", { s: shop.id });
  const own = `https://${shop.address}.dan.partners`;
  const box = question(page, "change-plan");
  const sentence = `Cards printed with ${own} stop working. Tell the owner to print new ones.`;
  // As a word of its own: "subdomainAddress", which the shop's page asks for, ends the same way.
  const asksFor = (text: string) => /\bmainAddress\b/.test(text);
  const questions = () => asked.filter(asksFor);
  const answered = () => page.waitForResponse((response) => response.url() === `${cloud}/graphql` && asksFor(response.request().postData() ?? ""));
  const openBox = async () => {
    await page.goto(`/shops/${shop.address}`);
    await expect(page.getByTestId("shop-plan")).toHaveText("Dan Pro");
    const response = answered();
    await fromMore(page, shop.name, "change-plan");
    await expect(box).toContainText(`Move ${shop.name} to Dan Basic?`);
    await response;
  };

  // Its main address is the one that always works, as the cloud says: nothing more than before.
  await page.goto(`/shops/${shop.address}`);
  await expect(page.getByTestId("shop-plan")).toHaveText("Dan Pro");
  expect(questions()).toHaveLength(0);
  await openBox();
  // The cloud has answered and the box has drawn it: only then does no sentence mean anything.
  await expect(box.getByTestId("cards-asked")).toBeAttached();
  await expect(box).not.toContainText("Cards printed with");

  // Its own, which no test cloud can be made to open: the answer is changed on its way.
  await change(page, { shop: (value: { mainAddress?: string }) => (value.mainAddress ? { ...value, mainAddress: own } : value) });
  await openBox();
  await expect(box).toContainText(sentence);
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(box.getByTestId("cards-stop")).toBeVisible();
  expect(await box.evaluate((dialog) => [...dialog.querySelectorAll("*")].filter((one) => one.getBoundingClientRect().right > window.innerWidth).length)).toBe(0);
  await page.setViewportSize({ width: 1440, height: 900 });

  // A cloud from before does not know the field: the shop's page and the box work as they did.
  await page.unrouteAll({ behavior: "wait" });
  await page.route(`${cloud}/graphql`, async (route) => {
    if (!asksFor(route.request().postData() ?? "")) return route.fallback();
    const response = await route.fetch();
    await route.fulfill({ response, json: { errors: [{ message: 'Unknown field "mainAddress" on type "AdminShop".' }] } });
  });
  await openBox();
  await expect(box.getByTestId("cards-asked")).toBeAttached();
  await expect(box).not.toContainText("Cards printed with");
  await expect(box).not.toContainText("mainAddress");
  await sayYes(page, "change-plan");
  await expect(said(page)).toContainText(`${shop.name} is on Dan Basic now.`);
});

test("a demo's own address that the cloud will not switch on is said in this app's words (DAN-258)", async ({ page, asDan }) => {
  const stamp = stampOf();
  const address = `demo-own-${stamp}`;
  await asDan("mutation($i: NewDemoShopInput!) { createDemoShop(input: $i) { id } }", { i: { addressName: address, name: `Own ${stamp}`, nameZh: "", from: "demo" } });
  // The cloud looks an address up only for a demo that had it as its main one, which no test can set up: the refusal is given as the cloud words it.
  const refusals = [
    ["address_not_ready", "這個網址暫時未能使用。你的二維碼會繼續使用一定能用的網址。", "This address does not work yet. Your QR codes stay on the address that always works."],
    ["address_not_checked", "Dan 暫時未能檢查，請幾分鐘後再試。", "Dan could not check just now. Try again in a few minutes."],
  ];
  let next = 0;
  await page.route(`${cloud}/graphql`, async (route) => {
    if (!(route.request().postData() ?? "").includes("setDemoSubdomain")) return route.fallback();
    const [code, chinese, english] = refusals[next];
    const response = await route.fetch({ postData: JSON.stringify({ query: "{ me { email } }" }) });
    await route.fulfill({ response, json: { errors: [{ message: `${english} ${chinese}`, extensions: { code } }] } });
  });
  await page.goto(`/shops/${address}`);
  const own = page.getByTestId("demo-own-address-switch");
  const box = question(page, "demo-own-address");
  for (const [at, [, chinese, english]] of refusals.entries()) {
    next = at;
    await own.click();
    await sayYes(page, "demo-own-address");
    await expect(box).toContainText(english);
    await expect(box).not.toContainText(chinese);
    await page.keyboard.press("Escape");
    await expect(box).toHaveCount(0);
    await aMoment(page);
  }
  await expect(own).toHaveAttribute("aria-checked", "false");
  await asDan("mutation($s: String!) { removeDemoShop(shop: $s) }", { s: address });
});

test("Dan makes a reset link, and another one that stops the first, which are recorded", async ({ page, request, join }) => {
  const stamp = stampOf();
  const shop = await join(`Reset ${stamp}`, `reset-${stamp}`);
  /** The owner chooses a new password with the link: the code they are refused with, or null. */
  const choose = async (link: string) => {
    const answer = await request.post(`${cloud}/graphql`, {
      headers: { origin: dashboard },
      data: { query: "mutation($t: String!, $p: String!) { resetPassword(token: $t, password: $p) { token } }", variables: { t: link.split("#")[1], p: "four quite small words" } },
    });
    return ((await answer.json()) as { errors?: { extensions?: { code?: string } }[] }).errors?.[0]?.extensions?.code ?? null;
  };
  await page.goto(`/shops/${shop.address}`);
  const links: string[] = [];
  for (let turn = 0; turn < 2; turn++) {
    await page.getByTestId("reset-link").click();
    await expect(question(page, "reset-link")).toContainText(shop.email);
    await expect(question(page, "reset-link")).toContainText("from before stops working.");
    await expect(question(page, "reset-link")).toContainText("Whoever has the link can take over the shop, so it goes only to that mailbox");
    await sayYes(page, "reset-link");
    await expect(page.getByTestId("email-status")).toBeVisible();
    links.push(await takeIt(page));
    expect(links[turn]).toMatch(RESET_LINK);
  }
  expect(links[0]).not.toBe(links[1]);
  expect(await choose(links[0])).not.toBeNull();
  expect(await choose(links[1])).toBeNull();

  await page.goto("/activity");
  await expect(loggedOf(page, "reset_link", shop.id)).toContainText(EMAIL);
});

test("an invite the cloud has emailed is not shown, and stays to copy for whoever says that it has not come (DAN-227)", async ({ page }) => {
  const email = `emailed-${stampOf()}@e2e.example`;
  // No mail leaves this cloud, so the page is told that one did.
  let link = "";
  await change(page, {
    invite: (made: { link: string }) => {
      link = made.link;
      return { ...made, emailDelivery: { status: "sent", message: null } };
    },
  });
  await page.goto("/people");
  await page.getByTestId("invite-new").click();
  await page.getByTestId("invite-email").fill(email);
  await sayYes(page, "invite-new");
  await expect(said(page)).toContainText(`Emailed to ${email}.`);
  await expect(page.getByTestId("shown-value")).toHaveCount(0);
  await page.getByRole("searchbox").fill(email);
  await page.getByRole("link", { name: email }).click();
  const sent = page.getByTestId("sent-link").filter({ visible: true });
  await expect(sent).toContainText(/Invite emailed at \d\d:\d\d/);
  await sent.getByRole("button").click();
  await expect(sent.getByRole("button")).toContainText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);
  // It is in this tab's memory only.
  await page.reload();
  await expect(page.getByTestId("invite")).toBeVisible();
  await expect(sent).toHaveCount(0);
});

test("a reset link goes to the owner alone: Dan reads when it was emailed, or that it did not go (DAN-294)", async ({ page, join }) => {
  const stamp = stampOf();
  const shop = await join(`Emailed ${stamp}`, `emailed-${stamp}`);
  // As a cloud that sends email answers: never with the link.
  let status = "sent";
  await change(page, { resetLink: (made: object) => ({ ...made, link: null, emailDelivery: { status, message: null } }) });
  await page.goto(`/shops/${shop.address}`);
  await page.getByTestId("reset-link").click();
  await expect(question(page, "reset-link")).toContainText("so it goes only to that mailbox and you do not see it.");
  await sayYes(page, "reset-link");
  await expect(said(page)).toContainText(`Emailed to ${shop.email}.`);
  await expect(page.getByTestId("shown-value")).toHaveCount(0);
  await expect(page.getByTestId("sent-link")).toContainText(/Reset link emailed at \d\d:\d\d/);
  await expect(page.getByTestId("sent-link").getByRole("button")).toHaveCount(0);

  // The next question says that this one stops. When its email does not go, the question stays and can be answered again.
  status = "failed";
  await page.getByTestId("reset-link").click();
  await expect(question(page, "reset-link")).toContainText("The link you made before stops working.");
  await sayYes(page, "reset-link");
  await expect(question(page, "reset-link")).toContainText("The cloud could not email it. Nobody has this link, and any reset link from before has stopped working. Try again in a few minutes.");
  await expect(page.getByTestId("sent-link")).toHaveCount(0);
  status = "sent";
  await sayYes(page, "reset-link");
  await expect(question(page, "reset-link")).toHaveCount(0);
  await expect(page.getByTestId("sent-link")).toContainText(/Reset link emailed at \d\d:\d\d/);
});

/* ---- Demos and test shops ---- */

test("Dan makes a demo from Takoyaki Party, switches its own address, opens it as its owner and removes it, and it is all recorded (DAN-105, DAN-121)", async ({ page }) => {
  // The demos the cloud makes at start are on a tab of their own, and never among the real shops.
  await page.goto("/shops");
  await page.getByTestId("shop-search").fill("pearl-party");
  await expect(page.getByTestId("no-shop-matches")).toContainText("Nothing here fits “pearl-party”");
  await page.getByRole("button", { name: "1 in Demo" }).click();
  const demo = (address: string) => page.locator(`[data-testid="demo-row"][data-shop="${address}"]`);
  await expect(demo("pearl-party")).toHaveCount(1);
  await page.getByTestId("shop-search").fill("");
  for (const address of ["demo", "pearl-party", "mill-lane", "elm-and-co", "holly-craft"]) await expect(demo(address)).toHaveCount(1);
  await expect(demo("demo")).toContainText("Takoyaki Party");

  // A new one. What is left out is said under its field.
  const stamp = stampOf();
  const [name, address] = [`Demo Test ${stamp}`, `demo-test-${stamp}`];
  await page.getByTestId("create-demo").click();
  const form = page.getByTestId("new-demo");
  await expect(form).toContainText("A copy of a demo");
  await expect(page.getByTestId("demo-from")).toHaveValue("demo");
  await page.getByTestId("new-demo-save").click();
  await expect(form).toContainText("Give it a name.");
  await page.getByTestId("demo-name").fill(name);
  await expect(page.getByTestId("demo-addressName")).toHaveValue(address);
  await page.getByTestId("demo-nameZh").fill("測試店");
  await page.getByTestId("new-demo-save").click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(said(page)).toContainText(`${name} is made.`);
  await expect(page.getByTestId("shop-status")).toHaveText("Demo");
  await expect(page.getByTestId("shop-taking-orders")).toHaveText("Yes");
  const id = (await page.getByTestId("shop-id").textContent())!;
  // It takes no real money and nobody signs in to it.
  await page.getByRole("button", { name: `More for ${name}`, exact: true }).click();
  await expect(page.getByTestId("more-menu").getByTestId("remove-demo")).toBeVisible();
  for (const never of ["remove-shop", "close-shop", "set-deal"]) await expect(page.getByTestId(never)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("reset-link")).toHaveCount(0);

  // Back leads to the Demo tab, also for somebody who was given the address.
  await page.reload();
  await page.getByTestId("back").click();
  await expect(page).toHaveURL(/\/shops\?show=demo/);
  const made = demo(address);
  await expect(made).toContainText(name);
  await expect(made.getByTestId("demo-orders-today")).toHaveText("0");

  // An address that a shop or a demo has already is refused, and what was typed stays. A half-filled form is not lost by a slip.
  await page.getByTestId("create-demo").click();
  await expect(page.getByTestId("demo-name")).toHaveValue("");
  await page.getByTestId("demo-name").fill("Taken");
  await page.getByTestId("demo-addressName").fill(address);
  await page.getByTestId("new-demo-save").click();
  await expect(form).toContainText("Another shop already has that address name.");
  await expect(page.getByTestId("demo-name")).toHaveValue("Taken");
  await page.keyboard.press("Escape");
  await expect(form).toContainText("Leave without saving?");
  await aMoment(page);
  await form.getByRole("button", { name: "Leave", exact: true }).click();
  await expect(form).toBeHidden();
  await aMoment(page);

  // Its own address (DAN-121): Pearl Party's is on, and a copy starts with it off.
  await expect(demo("pearl-party").getByTestId("demo-own-address-switch")).toHaveAttribute("aria-checked", "true");
  const own = made.getByTestId("demo-own-address-switch");
  await expect(own).toHaveAttribute("aria-checked", "false");
  await own.click();
  await expect(question(page, "demo-own-address")).toContainText(`Switch on ${address}.`);
  await sayYes(page, "demo-own-address");
  await expect(own).toHaveAttribute("aria-checked", "true");
  await own.click();
  await expect(question(page, "demo-own-address")).toContainText("It stops working at once.");
  await sayYes(page, "demo-own-address");
  await expect(own).toHaveAttribute("aria-checked", "false");

  await fromMore(page, name, "open-support", made);
  await sayYes(page, "open-support");
  await expect(page.getByTestId("shown-open")).toHaveAttribute("href", SUPPORT_LINK);
  await page.keyboard.press("Escape");

  await fromMore(page, name, "remove-demo", made);
  await expect(question(page, "remove-demo")).toContainText("This cannot be undone.");
  await expect(question(page, "remove-demo")).not.toContainText("built-in demo");
  await sayYes(page, "remove-demo");
  await expect(said(page)).toContainText(`${name} is removed.`);
  await expect(made).toHaveCount(0);
  await expect(demo("demo")).toHaveCount(1);

  await page.goto("/activity");
  for (const [action, words] of [["created_demo", "Made a demo shop"], ["demo_subdomain", "Switched a demo's own address"], ["opened_support", ""], ["removed_demo", "Removed a demo shop"]]) {
    await expect(loggedOf(page, action, id)).toContainText(words);
    await expect(loggedOf(page, action, id)).toContainText(EMAIL);
  }
});

test("Dan makes a test shop from a demo on Dan Pro, it is marked Test and left out of Home, and goes for good once its address name is typed (DAN-160)", async ({ page }) => {
  const realShops = async () => {
    await page.goto("/");
    const count = page.locator('[data-testid="count"][data-count="Real shops"] strong');
    await expect(count).toHaveText(/^\d+$/);
    return count.textContent();
  };
  const before = await realShops();

  const stamp = stampOf();
  const [name, address] = [`Test Cafe ${stamp}`, `test-cafe-${stamp}`];
  await page.goto("/shops?show=test");
  await page.getByTestId("make-test-shop").click();
  const form = page.getByTestId("new-test-shop");
  await form.getByTestId("test-shop-from").selectOption("mill-lane");
  await form.getByTestId("test-shop-name").fill(name);
  await expect(form.getByTestId("test-shop-addressName")).toHaveValue(address);
  await expect(form.getByTestId("test-shop-ownerEmail")).toHaveValue(`mock+${address}@dan.partners`);
  await form.getByTestId("test-shop-plan").selectOption("PRO");
  await form.getByTestId("test-shop-ownerEmail").fill("not an email");
  await page.getByTestId("new-test-shop-save").click();
  await expect(form).toContainText("Give the whole email.");
  const owner = `mock+${address}@e2e.example`;
  await form.getByTestId("test-shop-ownerEmail").fill(owner);
  await page.getByTestId("new-test-shop-save").click();
  await expect(question(page, "new-shop-link")).toContainText(`${name} is made`);
  await expect(page.getByTestId("email-status")).toBeVisible();
  expect(await takeIt(page)).toMatch(RESET_LINK);

  // Its page is open behind that.
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(page.getByTestId("shop-test")).toHaveText("Test");
  await expect(page.getByTestId("shop-plan")).toHaveText("Dan Pro");
  await expect(page.getByTestId("shop-details")).toContainText(owner);
  const id = (await page.getByTestId("shop-id").textContent())!;

  // In the list it is on the Test tab only, and Home does not count it.
  await page.getByTestId("back").click();
  await expect(page).toHaveURL(/\/shops\?show=test/);
  await page.getByTestId("shop-search").fill(address);
  const row = page.locator(`[data-testid="shop-row"][data-shop="${address}"]`);
  await expect(row.getByTestId("shop-row-plan")).toHaveText("Pro");
  await page.getByTestId("shop-tabs").getByRole("button", { name: /^Real/ }).filter({ visible: true }).click();
  await expect(row).toHaveCount(0);
  expect(await realShops()).toBe(before);

  // For good: only with its address name, in small letters or not. What was typed is gone when it is asked again.
  await page.goto(`/shops/${address}`);
  await expect(page.getByTestId("remove-shop")).toHaveCount(0);
  await fromMore(page, name, "remove-shop");
  const typed = page.getByTestId("remove-shop-typed");
  await expect(question(page, "remove-shop")).toContainText("This cannot be undone.");
  await expect(question(page, "remove-shop")).toContainText("The terms its owner accepted stay on record.");
  await typed.fill("not-it");
  await sayYes(page, "remove-shop");
  await expect(question(page, "remove-shop")).toContainText(`That is not its address name. Type ${address}.`);
  await typed.fill(address);
  await page.getByTestId("remove-shop-cancel").click();
  await expect(question(page, "remove-shop")).toHaveCount(0);
  await fromMore(page, name, "remove-shop");
  await expect(typed).toHaveValue("");
  await typed.fill(address.toUpperCase());
  await sayYes(page, "remove-shop");
  await expect(page).toHaveURL(/\/shops\?show=test/);
  await expect(said(page)).toContainText(`${name} is removed for good.`);
  await expect(page.getByTestId("read-at").first()).toBeVisible();
  await expect(row).toHaveCount(0);
  await page.goto(`/shops/${address}`);
  await expect(page.getByTestId("no-shop")).toBeVisible();

  await page.goto("/activity");
  await expect(loggedOf(page, "made_test_shop", id)).toContainText("Made a test shop");
  await expect(loggedOf(page, "made_test_shop", id)).toContainText(EMAIL);
  await expect(loggedOf(page, "removed_shop", id)).toContainText("Removed a shop for good");
  await expect(loggedOf(page, "removed_shop", id)).toContainText(address);
});

test("a suspended shop keeps its records: Dan downloads its orders for the owner who asks, and it is not removed for good while they are needed (DAN-318)", async ({ page, join, asDan }) => {
  const stamp = stampOf();
  const [name, address] = [`Records ${stamp}`, `records-${stamp}`];
  const shop = await join(name, address);
  await putOnSale(shop);
  const order = async (pay: "paid" | "later", qty: number) => {
    const { createOrder } = await shop.asOwner<{ createOrder: { id: string } }>(
      'mutation($pay: StaffPay, $qty: Int!) { createOrder(input: { source: counter, fulfilment: collection, customerName: "Alexandra", phone: "07700 900123", pay: $pay, lines: [{ number: 81, qty: $qty }] }) { id } }',
      { pay, qty },
    );
    return createOrder.id;
  };
  await order("paid", 2);
  await shop.asOwner("mutation($id: ID!) { cancelOrder(id: $id) { id } }", { id: await order("later", 1) });
  await asDan("mutation($s: String!) { closeShop(shop: $s) }", { s: shop.id });

  await page.goto(`/shops/${address}`);
  await expect(page.getByTestId("shop-status")).toHaveText("Suspended");
  await fromMore(page, name, "open-orders-file");
  const form = page.getByTestId("orders-file");
  await expect(form).toContainText(shop.email);
  const today = (await page.getByTestId("orders-file-to").inputValue())!;
  expect(today).toMatch(/^\d{4}-\d\d-\d\d$/);
  // What it starts with is the most that one file covers.
  await expect(page.getByTestId("orders-file-from")).toHaveValue(`${Number(today.slice(0, 4)) - 1}${today.slice(4, 8)}01`);

  // Days that cannot be are said at their field. Too many are the cloud's to refuse.
  const press = () => form.getByRole("button", { name: "Download" }).click();
  await page.getByTestId("orders-file-to").fill("2020-01-01");
  await press();
  await expect(form).toContainText("The last day is before the first.");
  await page.getByTestId("orders-file-to").fill(today);
  await page.getByTestId("orders-file-from").fill("2020-01-01");
  await press();
  await expect(form).toContainText("One file covers up to 13 months. Choose fewer days.");
  await page.getByTestId("orders-file-to").fill("2020-01-02");
  await press();
  await expect(form).toContainText(`${name} has no order on those days, so there is no file.`);

  await page.getByTestId("orders-file-from").fill(today);
  await page.getByTestId("orders-file-to").fill(today);
  const coming = page.waitForEvent("download");
  await press();
  const file = await coming;
  expect(file.suggestedFilename()).toBe(`orders-${address}-${today}-to-${today}.csv`);
  const text = await readFile(await file.path(), "utf8");
  expect(text).toContain("Egg fried rice");
  expect(text).not.toMatch(/Alexandra|900123/);
  await expect(form).toHaveCount(0);
  await expect(said(page)).toContainText(`Downloaded: 1 order, £8.40 in total, and 1 cancelled. Send the file only to ${shop.email}.`);
  // The shop stays suspended, and what was done is on record.
  await expect(page.getByTestId("shop-status")).toHaveText("Suspended");
  await page.getByTestId("shop-tabs").getByRole("button", { name: "History" }).filter({ visible: true }).click();
  await expect(page.getByTestId("shop-history")).toContainText("Made a file of the shop's orders");

  // Its records are needed, so it is still there after a yes.
  await fromMore(page, name, "remove-shop");
  await expect(question(page, "remove-shop")).toContainText("for 7 years after an order that was paid or accepted");
  await page.getByTestId("remove-shop-typed").fill(address);
  await sayYes(page, "remove-shop");
  await expect(question(page, "remove-shop")).toContainText("The records of this shop are still needed, so it cannot be removed.");
  await expect(question(page, "remove-shop")).toContainText("It has an order of the last 7 years that was paid or accepted and an order that is not finished.");
  await aMoment(page);
  await page.getByTestId("remove-shop-cancel").click();
  await page.goto(`/shops/${address}`);
  await expect(page.getByTestId("shop-status")).toHaveText("Suspended");
});

/* ---- AI keys, and a menu for a shop ---- */

/** Makes an AI key on its page, and gives it with its row there. */
async function makeKey(page: Page, name: string) {
  await page.goto("/ai-keys");
  await page.getByTestId("make-ai-key").click();
  await page.getByTestId("ai-key-name").fill(name);
  await sayYes(page, "make-ai-key");
  await expect(question(page, "make-ai-key")).toContainText("Your new AI key");
  const key = await takeIt(page);
  expect(key).toMatch(/^dan_ak_[0-9a-f]{64}$/);
  return { key, row: page.getByTestId("ai-key-row").filter({ hasText: name }) };
}

async function revokeKey(page: Page, name: string) {
  await page.goto("/ai-keys");
  const row = page.getByTestId("ai-key-row").filter({ hasText: name });
  await expect(row.getByTestId("ai-key-last-used")).toBeVisible();
  await expect(row.getByTestId("ai-key-last-used")).not.toContainText("Never used");
  await row.getByTestId("revoke-ai-key").click();
  await expect(question(page, "revoke-ai-key")).toContainText(name);
  await sayYes(page, "revoke-ai-key");
  await expect(said(page)).toContainText(`${name} is revoked.`);
  // The ones that no longer work are folded away.
  await expect(row.getByTestId("revoke-ai-key")).toHaveCount(0);
}

test("Dan makes an AI key, an assistant removes a built-in demo with it, and Dan makes the demo again and revokes the key, which is all recorded (DAN-116)", async ({ page }) => {
  const name = `E2E key ${stampOf()}`;
  await page.goto("/ai-keys");
  await expect(page.getByTestId("mcp-url")).toHaveText(`${cloud}/mcp`);
  await page.getByTestId("make-ai-key").click();
  await sayYes(page, "make-ai-key");
  await expect(question(page, "make-ai-key")).toContainText("Give it a name.");
  await page.keyboard.press("Escape");

  // Shown once, and then listed by its name and its last 4 characters only.
  const { key, row } = await makeKey(page, name);
  await expect(row).toContainText(key.slice(-4));
  await expect(page.locator("body")).not.toContainText(key);
  await expect(row.getByTestId("ai-key-last-used")).toHaveText("Never used");

  const ask = asAssistant(page, key);
  const started = await ask({ id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "e2e", version: "1" } } });
  expect(started.status()).toBe(200);
  expect((await started.json()).result.serverInfo.name).toBe("dan-admin");
  const removed = await ask({ id: 2, method: "tools/call", params: { name: "remove_demo_shop", arguments: { shop: "the-oak-room" } } });
  expect((await removed.json()).result.isError, await removed.text()).toBe(false);

  // The Demo tab says which one is missing, and makes it again.
  await page.goto("/shops?show=demo");
  await expect(page.getByTestId("missing-demos")).toContainText("The Oak Room is missing.");
  await page.getByTestId("remake-demos").click();
  await sayYes(page, "remake-demos");
  // The cloud fills the whole demo in first, which takes some seconds.
  await expect(said(page)).toContainText("The Oak Room is back.", { timeout: 20_000 });
  await expect(page.locator('[data-testid="demo-row"][data-shop="the-oak-room"]')).toHaveCount(1);
  await expect(page.getByTestId("missing-demos")).toHaveCount(0);

  await revokeKey(page, name);
  expect((await ask({ id: 3, method: "ping" })).status()).toBe(401);

  // What the key did is under its name, and what Dan did under his email.
  await page.goto("/activity");
  await expect(logged(page, "removed_demo", name)).toContainText(`AI key ${name}, made by ${EMAIL}`);
  await expect(logged(page, "remade_demos", EMAIL)).toContainText("Made the built-in demos again");
  await expect(logged(page, "made_ai_key", name)).toContainText(EMAIL);
  await expect(logged(page, "revoked_ai_key", name)).toContainText(EMAIL);
});

test("Dan saves a menu draft in a shop from a CSV, an assistant saves one through the admin MCP, and the owner has both to publish (DAN-144)", async ({ page, join }) => {
  const stamp = stampOf();
  const shop = await join(`Menu Draft ${stamp}`, `menu-draft-${stamp}`);
  await page.goto(`/shops/${shop.address}`);
  await fromMore(page, shop.name, "open-menu-draft");
  const form = page.getByTestId("menu-draft");
  await page.getByTestId("menu-draft-save").click();
  await expect(form).toContainText("Choose the CSV file first.");
  const csv = ["number,name_en,name_zh,price,category_en,category_zh", "81,Egg fried rice,蛋炒飯,4.20,Rice,飯", "82,Boiled rice,白飯,2.80,Rice,飯"].join("\n");
  await page.getByTestId("menu-draft-csv").setInputFiles({ name: "menu.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.getByTestId("menu-draft-save").click();
  await expect(said(page)).toContainText("Saved a menu draft with 2 items (0 still need a price, 0 to check). Nothing was published. The owner publishes it on the Menu page");
  await expect(form).toBeHidden();

  // An assistant with an AI key: a menu it read, with a price that was not printed.
  const name = `Menu key ${stamp}`;
  const { key } = await makeKey(page, name);
  const items = [{ number: 300, nameEn: "Salt and pepper squid", nameZh: "椒鹽魷魚", pricePence: null, confidence: 0.6, allergens: ["molluscs"] }];
  const drafted = await asAssistant(page, key)({
    id: 1,
    method: "tools/call",
    params: { name: "draft_shop_menu", arguments: { shop: shop.address, sourceName: "Specials board photo", categories: [{ nameEn: "Chef's specials", nameZh: "廚師推介", items }] } },
  });
  const { result } = (await drafted.json()) as { result: { isError: boolean; structuredContent: object } };
  expect(result.isError, JSON.stringify(result)).toBe(false);
  expect(result.structuredContent).toMatchObject({ items: 1, pricesMissing: 1, toCheck: 1 });

  // The owner has both to check and publish, and the menu is as it was.
  const { menuImports, catalog } = await shop.asOwner<{ menuImports: { origin: string; status: string; sourceName: string }[]; catalog: { items: { nameEn: string }[] } }>(
    "{ menuImports { origin status sourceName } catalog { items { nameEn } } }",
  );
  expect(menuImports.map((draft) => [draft.origin, draft.status, draft.sourceName]).sort()).toEqual([
    ["dan", "draft", "Specials board photo"],
    ["dan", "draft", "menu.csv"],
  ]);
  expect(catalog.items.map((item) => item.nameEn)).not.toContain("Salt and pepper squid");

  await revokeKey(page, name);
  await page.goto("/activity");
  const drafts = page.locator(`[data-testid="activity-entry"][data-action="menu_draft"][data-shop="${shop.id}"]`);
  await expect(drafts).toHaveCount(2);
  await expect(drafts.filter({ hasText: `AI key ${name}, made by ${EMAIL}` })).toHaveCount(1);
  await expect(drafts.filter({ hasNotText: "AI key" })).toContainText("Saved a menu draft");
  await expect(drafts.filter({ hasNotText: "AI key" })).toContainText(EMAIL);
});

/* ---- Own domains ---- */

test("Dan connects a domain that is ready, refuses one with a reason, and clears one the owner removed, and it is all recorded (DAN-123)", async ({ page, request, join, asDan }) => {
  test.skip(!process.env.DAN_E2E_DNS, "Set DAN_E2E_DNS=http://127.0.0.1:9150 with a cloud on the stand-in DNS (README).");
  const stamp = stampOf();
  const shop = await join(`Domains ${stamp}`, `domains-${stamp}`);
  const move = (plan: "PRO" | "BASIC") => asDan("mutation($s: String!, $p: Plan!) { setPlan(shop: $s, plan: $p) { plan } }", { s: shop.id, p: plan });
  await move("PRO");

  // Their DNS, at the stand-in: Cloudflare runs the domain; order. points at Vercel, menu. and www. at nothing yet.
  const zone = `dragon-${stamp}.co.uk`;
  const set = (name: string, type: string, data: string) => request.post(`${process.env.DAN_E2E_DNS}/records`, { data: { name, type, answer: [{ name, type, data }] } });
  await set(zone, "NS", "dina.ns.cloudflare.com.");
  await set(`order.${zone}`, "CNAME", "b9873fdfead3f38d.vercel-dns-017.com.");
  for (const name of ["order", "menu", "www"]) await shop.asOwner("mutation($d: String!) { addOwnDomain(domain: $d) { maxDomains } }", { d: `${name}.${zone}` });

  const row = (name: string) => page.locator(`[data-testid="domain-row"][data-domain="${name}.${zone}"]`);
  const open = (name: string) => page.locator(`[data-testid="domain-request"][data-domain="${name}.${zone}"]`);

  // Only the one that is ready waits for Dan. On Home it is a row that opens it in the Inbox.
  await page.goto("/");
  await expect(page.locator('[data-testid="waiting-for"][data-what="ready"]').first()).toContainText("Ready");
  await page.goto("/inbox?tab=domains");
  await expect(page.getByTestId("domains-ready").locator(row("order"))).toBeVisible();
  for (const name of ["menu", "www"]) await expect(row(name)).toHaveCount(0);

  // The others are their owner's turn: with the record, and what the cloud's check found.
  await page.getByTestId("show").click();
  await page.getByRole("menuitemradio", { name: "Their turn" }).click();
  await row("menu").getByRole("link").click();
  await expect(open("menu").getByTestId("domain-status")).toHaveText("Waiting for its record");
  await expect(open("menu").getByTestId("domain-found")).toContainText("No record yet.");
  // Connecting one whose record nobody has seen warns first.
  await fromMore(page, `menu.${zone}`, "connect-domain");
  await expect(page.getByTestId("connect-waiting")).toContainText("has not seen the record");
  await page.keyboard.press("Escape");
  await expect(question(page, "connect-domain")).toHaveCount(0);

  // A refusal needs a reason, which the owner then reads.
  await row("www").getByRole("link").click();
  await expect(open("www")).toBeVisible();
  await page.getByTestId("refuse-domain").click();
  await sayYes(page, "refuse-domain");
  await expect(question(page, "refuse-domain")).toContainText("Give a reason the owner can read.");
  const reason = "This domain belongs to another business.";
  await page.getByTestId("refuse-reason").fill(reason);
  await sayYes(page, "refuse-domain");
  await expect(said(page)).toContainText(`www.${zone} is refused.`);
  await expect(page.getByTestId("domains-refused").locator(row("www"))).toBeVisible();
  await row("www").getByRole("link").click();
  await expect(open("www").getByTestId("domain-reason")).toHaveText(reason);
  const owned = async () => (await shop.asOwner<{ addresses: { domains: string[]; requests: { domain: string; status: string; reason: string | null }[] } }>("{ addresses { domains requests { domain status reason } } }")).addresses;
  expect((await owned()).requests.find(({ domain }) => domain === `www.${zone}`)).toMatchObject({ status: "refused", reason });

  // The ready one: its record, who runs its DNS, and what to do in Vercel first.
  await page.goto("/inbox?tab=domains");
  await row("order").getByRole("link").click();
  await expect(open("order").getByTestId("domain-status")).toHaveText("Ready to connect");
  await expect(open("order").getByTestId("domain-record").locator("dd")).toHaveText(["CNAME", "order", "b9873fdfead3f38d.vercel-dns-017.com"]);
  await expect(open("order")).toContainText("Cloudflare");
  await expect(open("order").getByTestId("domain-shop")).toHaveText(shop.name);
  await expect(open("order").getByTestId("vercel-steps")).toContainText("Valid Configuration");

  // On Dan Basic an own domain does not work, so then it does not wait for Dan and has no red button (DAN-227).
  await move("BASIC");
  await page.reload();
  await expect(open("order").getByTestId("domain-on-basic")).toBeVisible();
  await expect(page.getByTestId("domains-basic").locator(row("order"))).toBeVisible();
  await expect(page.getByTestId("connect-domain")).toHaveCount(0);
  await move("PRO");
  await page.reload();
  await expect(page.getByTestId("domains-ready").locator(row("order"))).toBeVisible();
  await page.getByTestId("connect-domain").click();
  await expect(question(page, "connect-domain")).toContainText("Settings, Domains");
  await expect(page.getByTestId("connect-waiting")).toHaveCount(0);
  await sayYes(page, "connect-domain");
  await expect(said(page)).toContainText(`order.${zone} is connected.`);
  await expect(row("order")).toHaveCount(0);
  expect((await owned()).domains).toContain(`https://order.${zone}`);
  await page.goto(`/shops/${shop.address}`);
  await expect(page.locator(`[data-testid="shop-domain"][data-domain="order.${zone}"]`)).toContainText("Connected");

  // The owner removes it: it stops at once, and waits here until Dan has taken it out of Vercel.
  await shop.asOwner("mutation($d: String!) { removeOwnDomain(domain: $d) { domains } }", { d: `order.${zone}` });
  await page.goto("/inbox?tab=domains");
  await page.getByTestId("domains-removed").locator(row("order")).getByRole("link").click();
  await expect(open("order").getByTestId("domain-status")).toHaveText("Removed by its owner");
  await page.getByTestId("clear-domain").click();
  await expect(question(page, "clear-domain")).toContainText("it stopped working in Dan at once");
  await sayYes(page, "clear-domain");
  await expect(said(page)).toContainText(`order.${zone} is done.`);
  await expect(row("order")).toHaveCount(0);

  await page.goto("/activity");
  await expect(logged(page, "approved_domain", zone)).toContainText("Connected an own domain");
  await expect(logged(page, "refused_domain", zone)).toContainText(reason);
  await expect(logged(page, "cleared_domain", zone)).toContainText("Took a removed domain out of Vercel");
  for (const action of ["approved_domain", "refused_domain", "cleared_domain"]) await expect(logged(page, action, zone)).toContainText(EMAIL);
});

/* ---- Home ---- */

test("Home says what is waiting for Dan first, a service that is down before the rest, and says so when nothing is (DAN-226)", async ({ page }) => {
  // The cloud's own answers, with what is waiting changed: these states cannot all be made on one cloud.
  type Overview = { services: { name: string; state: string; detail: string }[] };
  const person = { shopId: null, shopRemoved: false, askedAgainAt: null, lastSentAt: null, answers: [] };
  const now = Date.now();
  const threeHoursAgo = new Date(now - 3 * 3_600_000).toISOString();
  const today = new Date(now).toISOString();
  let isDown = false;
  let waits: { people: object[]; domains: object[] } = { people: [], domains: [] };
  await change(page, {
    overview: (overview: Overview) => ({
      ...overview,
      services: overview.services.map((service, at) => (isDown && at === 1 ? { ...service, state: "down", detail: "It does not answer." } : { ...service, state: "ok" })),
    }),
    waitlist: () => waits.people,
    domainRequests: () => waits.domains,
  });
  await page.goto("/");
  await expect(page.getByTestId("waiting-words")).toHaveText("Nothing is waiting for you.");
  await expect(page.getByTestId("nothing-waiting")).toBeVisible();
  await expect(page.getByTestId("services").locator("summary")).toContainText("The database answers.");
  await expect(page.getByTestId("service").first()).toBeHidden();
  await expect(page.locator(".menu").getByTestId("waiting-number")).toHaveCount(0);

  isDown = true;
  waits = {
    people: [
      { ...person, email: "mei@lotus.example", askedAt: threeHoursAgo, lastSentAt: threeHoursAgo, invitedAt: null },
      { ...person, email: "invited@lotus.example", askedAt: today, lastSentAt: today, invitedAt: today },
    ],
    domains: [
      {
        shop: "lotus",
        shopName: "Lotus House",
        addressName: "lotus-house",
        plan: "pro",
        domain: "order.lotus.example",
        status: "ready",
        recordType: "CNAME",
        recordName: "order",
        recordValue: "b9873fdfead3f38d.vercel-dns-017.com",
        provider: null,
        nameserver: null,
        found: null,
        foundValue: null,
        checkedAt: today,
        requestedAt: today,
        reason: null,
        removedAt: null,
      },
    ],
  };
  await page.reload();
  // What is down is said first, and is not one of the things to settle.
  await expect(page.getByTestId("waiting-words")).toHaveText("2 things are waiting for you.");
  const rows = page.getByTestId("waiting-for");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText("does not answer");
  await expect(rows.nth(1)).toContainText("order.lotus.example");
  await expect(rows.nth(2)).toContainText("mei@lotus.example");
  await expect(rows.nth(2)).toContainText("3 h");
  await expect(page.getByTestId("their-turn")).toContainText(/1\sinvited/);
  // Every line of the services is open then.
  await expect(page.locator('[data-testid="service"][data-state="down"]')).toBeVisible();
  await expect(page.locator('[data-testid="service"][data-state="down"]')).toContainText("It does not answer.");
  // A row opens that very item.
  await rows.nth(1).getByRole("link").click();
  await expect(page.getByTestId("domain-name")).toHaveText("order.lotus.example");
});

test("figures that cannot be read are a dash and never 0, and the names stand without them (DAN-227)", async ({ page, join }) => {
  const stamp = stampOf();
  const shop = await join(`Figures ${stamp}`, `figures-${stamp}`);
  await page.route(`${cloud}/graphql`, async (route) => {
    const { query } = route.request().postDataJSON() as { query: string };
    if (!query.includes("usage")) return route.fallback();
    await route.fulfill({ json: { data: null, errors: [{ message: "The figures are asleep.", extensions: { code: "internal" } }] }, headers: { "access-control-allow-origin": "*" } });
  });
  await page.goto("/");
  for (const figure of ["orders", "sales", "online", "active"]) await expect(page.getByTestId(`platform-${figure}`)).toHaveText("-not read");
  await expect(page.locator('[data-testid="count"][data-count="Real shops"] strong')).toHaveText(/^\d+$/);
  await expect(page.locator('[data-testid="count"][data-count="No order yet"] strong')).toHaveText("-not read");

  await page.goto("/shops");
  await page.getByTestId("shop-search").fill(shop.address);
  const row = page.getByTestId("shop-row");
  await expect(row).toContainText(shop.name);
  await expect(row.getByTestId("shop-orders")).toHaveText("-not read");
  await expect(page.getByRole("button", { name: "Try again" }).first()).toBeVisible();
});

/* ---- With the keyboard alone ---- */

test("the Inbox works with the keyboard alone: the letters go from one to the next, and nothing is settled by a letter", async ({ page, request, asDan }) => {
  const stamp = stampOf();
  const emails = [`keys-a-${stamp}@e2e.example`, `keys-b-${stamp}@e2e.example`];
  for (const email of emails) await sendTheForm(request, email, { message: `Keys ${stamp}` });
  await page.goto("/inbox?tab=requests");
  const rows = page.getByTestId("waiting");
  await expect(rows.nth(1)).toBeVisible();
  const openEmail = () => page.getByTestId("join-request").getAttribute("data-email");
  const [first, second] = await rows.evaluateAll((all) => all.slice(0, 2).map((row) => row.getAttribute("data-email")));
  await expect.poll(openEmail).toBe(first);
  await page.keyboard.press("j");
  await expect.poll(openEmail).toBe(second);
  await page.keyboard.press("k");
  await expect.poll(openEmail).toBe(first);
  for (const letter of ["i", "e", "x", "r", "c", "d"]) await page.keyboard.press(letter);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);

  // A question has the focus on the safe answer, and gives it back.
  await page.getByTestId("invite").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("invite-cancel")).toBeFocused();
  await aMoment(page);
  await page.keyboard.press("Enter");
  await expect(question(page, "invite")).toHaveCount(0);
  await expect(page.getByTestId("invite")).toBeFocused();
  const { waitlist } = await asDan<{ waitlist: { email: string; invitedAt: string | null }[] }>("{ waitlist { email invitedAt } }");
  for (const email of emails) expect(waitlist.find((entry) => entry.email === email)?.invitedAt).toBeNull();
});
