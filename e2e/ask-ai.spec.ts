import { randomUUID } from "node:crypto";
import type { APIRequestContext, Page } from "@playwright/test";
import type { Card, ChatReply, ChatRequest, ModelChoice, ToolCall } from "../src/lib/ai/chat";
import { aMoment, cloud, EMAIL, expect, fits, logged, OFF, on, question, said, sayYes, signedInAs, SIZES, stampOf, test as base, type Session } from "./dan";

/*
 * Ask AI (DAN-281): its keys, the chat, and the yes that every change waits
 * for. No AI provider is ever asked, so what the model says is made up here.
 * The keys, the cards and the changes are the cloud's own.
 */

type Fault = { status: number; json: { error: string; code: string } };

/** Stands in for the two routes of this app that ask a provider. */
type Model = {
  /** What it answers next, in order. */
  next: (ChatReply | Fault)[];
  /** What it was asked. */
  heard: ChatRequest[];
  /** The models that a key can use, or why they cannot be read. */
  models: ModelChoice[] | Fault;
};

const isFault = (answer: ChatReply | ModelChoice[] | Fault): answer is Fault => "status" in answer;
const NOT_SET_UP: Fault = { status: 503, json: { error: "Ask AI is not set up yet: ADMIN_SERVER_SECRET is missing on this app's server, or is shorter than 32 characters.", code: "admin_secret_missing" } };

/** Looks like a key, and is none. */
const madeUpKey = () => `sk-made-up-${randomUUID()}`;

const test = base.extend<{ model: Model; providerKey: { id: string; label: string } }>({
  // In every test here, asked for or not: a test never reaches a provider.
  model: [
    async ({ page }, give) => {
      const model: Model = { next: [], heard: [], models: [{ id: "model-a", label: "Model A" }, { id: "model-b", label: "Model B" }] };
      await page.route("**/api/ai/models*", (route) => route.fulfill(isFault(model.models) ? model.models : { json: { models: model.models } }));
      await page.route("**/api/ai/chat", (route) => {
        model.heard.push(route.request().postDataJSON() as ChatRequest);
        const answer = model.next.shift() ?? says("Nothing more to say.");
        return route.fulfill(isFault(answer) ? answer : { json: answer });
      });
      await give(model);
    },
    { auto: true },
  ],
  /** A key of this test's own, which a chat starts with. */
  providerKey: async ({ asDan }, give) => {
    const input = { provider: "ANTHROPIC", label: `E2E ${stampOf()}`, secret: madeUpKey(), defaultModel: "model-a" };
    const { addProviderKey: key } = await asDan<{ addProviderKey: { id: string; label: string } }>("mutation($i: NewProviderKey!) { addProviderKey(input: $i) { id label } }", { i: input });
    await asDan("mutation($id: String!) { setDefaultProviderKey(id: $id) { id } }", { id: key.id });
    await give(key);
    await asDan("mutation($id: String!) { removeProviderKey(id: $id) }", { id: key.id });
  },
});

test.skip(!on, OFF);
test.beforeEach(async ({ page }) => page.setViewportSize({ width: 1440, height: 900 }));

function says(text: string, { calls = [], results = [], waiting = [] }: Partial<Pick<ChatReply, "results" | "waiting"> & { calls: ToolCall[] }> = {}): ChatReply {
  const made = { keyId: "k", provider: "ANTHROPIC", model: "model-a", set: "s" } as const;
  return { message: { role: "assistant", made, raw: null, text, calls }, results, waiting, stop: calls.length > 0 ? "tools" : "done" };
}

/** The model asks for a change, and the cloud answers with its card, as this app's own server passes it on. */
async function asksFor(request: APIRequestContext, { token }: Session, text: string, call: Pick<ToolCall, "id" | "name" | "args">): Promise<ChatReply> {
  const answer = await request.post(`${cloud}/mcp`, {
    headers: { authorization: `Bearer ${token}`, accept: "application/json, text/event-stream" },
    data: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: call.name, arguments: call.args } },
  });
  const { result } = (await answer.json()) as { result: { structuredContent: { needsConfirm: Card } } };
  const change: ToolCall = { ...call, title: call.name, changes: true };
  return says(text, { calls: [change], waiting: [{ call: change, card: result.structuredContent.needsConfirm }] });
}

const drawer = (page: Page) => page.getByTestId("ask-ai");
/** One in the menu, and one in the head of a page on a phone. */
const opener = (page: Page) => page.getByTestId("open-ask-ai").filter({ visible: true });
const answers = (page: Page) => page.getByTestId("ask-answer");
const cardOf = (page: Page) => page.getByTestId("ask-card");

async function ask(page: Page, text: string) {
  await page.getByTestId("ask-field").fill(text);
  await page.getByTestId("ask-field").press("Enter");
  await expect(page.getByTestId("ask-question").last()).toContainText(text);
}

/* ---- The keys ---- */

test("Dan adds a key, picks its model, renames, replaces and deletes it, and it never comes back to the browser, which is all recorded", async ({ page, providerKey }) => {
  const name = `Router ${stampOf()}`;
  const [first, second] = [madeUpKey(), madeUpKey()];
  const came: Promise<string>[] = [];
  page.on("response", (response) => {
    if (response.request().resourceType() === "fetch") came.push(response.text().catch(() => ""));
  });
  await page.goto("/ai/keys");
  await expect(page.getByTestId("provider-key-notice")).toContainText("What becomes of them");
  await expect(page.getByTestId("provider-key-notice")).toContainText("go to the AI provider whose key is in use");
  const row = page.getByTestId("provider-key-row").filter({ hasText: name });
  const fromRow = async (what: string) => {
    await aMoment(page);
    await row.getByTestId("provider-key-more").click();
    await page.getByTestId(what).click();
  };

  // The form says where the words go, and which provider passes them on.
  const form = page.getByTestId("new-provider-key");
  const save = page.getByTestId("new-provider-key-save");
  await page.getByTestId("add-provider-key").click();
  await expect(form).toContainText("go to the AI provider whose key is in use");
  await form.getByTestId("provider-key-provider").selectOption({ label: "OpenRouter" });
  await expect(form).toContainText("OpenRouter passes the chat on");
  await form.getByTestId("provider-key-label").fill(name);
  await aMoment(page);
  await save.click();
  await expect(form).toContainText("Paste the key.");
  // The cloud's own refusal stands at the field it is about.
  await form.getByTestId("provider-key-secret").fill("too-short");
  await save.click();
  await expect(form).toContainText("That does not look like an API key.");
  await form.getByTestId("provider-key-secret").fill(first);
  await save.click();

  // Only now can the provider say which models it can use.
  const start = page.getByTestId("new-key-model");
  await start.getByTestId("model").selectOption({ label: "Model B" });
  await aMoment(page);
  await page.getByTestId("new-key-model-save").click();
  await expect(said(page)).toContainText(`${name} starts with model-b.`);
  await expect(row).toContainText(`…${first.slice(-4)}`);
  await expect(row).toContainText("OpenRouter · model-b");
  await expect(row).toContainText(`by ${EMAIL}`);
  await expect(row.getByTestId("provider-key-last-used")).toHaveText("Never used");

  // A model that is not on the list yet is typed.
  await fromRow("edit-provider-key");
  const edit = page.getByTestId("edit-key");
  await edit.getByTestId("provider-key-label").fill(`${name} again`);
  await edit.getByTestId("model").selectOption({ label: "Type a model's id…" });
  await edit.getByTestId("model").fill("model-of-tomorrow");
  await aMoment(page);
  await page.getByTestId("edit-key-save").click();
  await expect(row).toContainText(`${name} again`);
  await expect(row).toContainText("OpenRouter · model-of-tomorrow");

  await fromRow("replace-provider-key");
  await page.getByTestId("replace-key").getByTestId("provider-key-secret").fill(second);
  await aMoment(page);
  await page.getByTestId("replace-key-save").click();
  await expect(row).toContainText(`…${second.slice(-4)}`);
  await expect(row).toContainText("Replaced");

  // The one that a chat starts with stands first.
  await expect(page.getByTestId("provider-key-row").first()).toContainText(providerKey.label);
  await fromRow("default-provider-key");
  await sayYes(page, "default-provider-key");
  await expect(page.getByTestId("provider-key-row").first()).toContainText(name);
  await expect(row).toContainText("Default");

  await fromRow("delete-provider-key");
  await expect(question(page, "delete-provider-key")).toContainText("OpenRouter still takes this key.");
  await sayYes(page, "delete-provider-key");
  await expect(row).toHaveCount(0);
  await expect(page.getByTestId("provider-key-row").first()).toContainText(providerKey.label);

  const kept = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, location.href, document.title, document.documentElement.outerHTML]));
  const seen = [...(await Promise.all(came)), kept].join("\n");
  expect(seen).toContain(`"${second.slice(-4)}"`);
  for (const key of [first, second]) expect(seen).not.toContain(key);

  await page.goto("/activity?what=keys");
  for (const action of ["added_provider_key", "edited_provider_key", "replaced_provider_key", "default_provider_key", "removed_provider_key"]) await expect(logged(page, action, name)).toContainText(EMAIL);
});

/* ---- What it may do ---- */

test("a change waits for Dan: the cloud says what it does and to whom, a no changes nothing, and a yes does it once, beside what Dan had typed", async ({ page, request, session, join, model, providerKey }) => {
  const stamp = stampOf();
  const shop = await join(`Ask House ${stamp}`, `ask-house-${stamp}`);
  const suspend = (id: string, text: string) => asksFor(request, session, text, { id, name: "suspend_shop", args: { shop: shop.id } });
  await page.goto(`/shops/${shop.id}`);
  await expect(page.getByTestId("shop-status")).toHaveText("Active");
  await opener(page).click();
  await expect(page.getByTestId("ask-about")).toContainText(`About this shop: ${shop.name}`);

  model.next.push(await suspend("c1", "I can suspend it for you."));
  await ask(page, "Suspend this shop, please.");
  // What is open goes along by its id alone. Its name could hold anything.
  expect(model.heard).toEqual([{ keyId: providerKey.id, model: "model-a", messages: [{ role: "user", text: "Suspend this shop, please.", about: { kind: "shop", id: shop.id }, day: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) }] }]);
  await expect(cardOf(page)).toContainText("Nothing has happened yet.");
  await expect(cardOf(page).getByRole("heading")).toHaveText(`Suspend ${shop.name}?`);
  await expect(cardOf(page)).toContainText("you can restore it");
  await expect(cardOf(page).getByRole("link", { name: shop.name })).toHaveAttribute("href", `/shops/${shop.id}`);
  await expect(cardOf(page)).toContainText(shop.id);

  model.next.push(says("Then I leave it as it is."));
  await aMoment(page);
  await page.getByTestId("ask-decline").click();
  await expect(answers(page).last()).toHaveText("Then I leave it as it is.");
  await expect(cardOf(page)).toHaveCount(0);
  await expect(page.getByTestId("ask-change")).toContainText("Not done. You said no");
  expect(model.heard.at(-1)!.messages.at(-1)).toEqual({ role: "tools", results: [expect.objectContaining({ id: "c1", isError: true, isDeclined: true })] });
  await expect(page.getByTestId("shop-status")).toHaveText("Active");

  // The chat goes along to another page, and stays beside it.
  await page.locator(".menu").getByRole("link", { name: /^Shops/ }).click();
  await page.getByTestId("shop-search").fill(shop.address);
  const row = page.getByTestId("shop-row");
  await expect(row).toHaveCount(1);
  await expect(row).not.toContainText("Suspended");
  model.next.push(await suspend("c2", "Here it is again."), says("It is suspended."));
  await ask(page, "Do it after all.");
  await aMoment(page);
  await page.getByTestId("ask-confirm").dblclick();
  await expect(answers(page).last()).toHaveText("It is suspended.");
  await expect(page.getByTestId("ask-change").last()).toContainText("Done");
  expect(model.heard.at(-1)!.messages.at(-1)).toEqual({ role: "tools", results: [expect.objectContaining({ id: "c2", isError: false })] });
  // The page beside it knows, and what was typed is still there.
  await expect(row).toContainText("Suspended");
  await expect(page.getByTestId("shop-search")).toHaveValue(shop.address);

  // Once, and it says how.
  await page.goto(`/shops/${shop.id}`);
  await page.getByTestId("shop-tabs").getByRole("button", { name: "History" }).click();
  const line = page.getByTestId("shop-history").locator('[data-action="closed_shop"]');
  await expect(line).toHaveCount(1);
  await expect(line).toContainText(`${EMAIL}, through Ask AI`);
});

test("a yes counts only for the card as the cloud has it now: to any other nothing happens, and the new card is shown", async ({ page, request, session, join, asDan, model, providerKey }) => {
  const stamp = stampOf();
  const shop = await join(`Ask Again ${stamp}`, `ask-again-${stamp}`);
  const today = await asksFor(request, session, "Here it is.", { id: "c1", name: "suspend_shop", args: { shop: shop.id } });
  const [{ call, card }] = today.waiting;
  model.next.push({ ...today, waiting: [{ call, card: { ...card, title: "Suspend the shop as it was before?", seal: "0".repeat(64) } }] }, says("It is suspended."));
  await page.goto("/ai");
  await expect(page.getByTestId("ask-key")).toHaveValue(providerKey.id);
  await ask(page, `Suspend ${shop.address}.`);
  await expect(cardOf(page).getByRole("heading")).toHaveText("Suspend the shop as it was before?");
  await aMoment(page);
  await page.getByTestId("ask-confirm").click();
  await expect(cardOf(page)).toContainText("This has changed since you read it. Nothing has happened yet: read it again.");
  await expect(cardOf(page).getByRole("heading")).toHaveText(card.title);
  const statusNow = async () => (await asDan<{ shop: { status: string } }>("query($id: String!) { shop(id: $id) { status } }", { id: shop.id })).shop.status;
  const before = await statusNow();

  // It has to be read before its yes counts, so a press right away is dropped.
  await page.getByTestId("ask-confirm").click();
  await expect(cardOf(page)).toHaveCount(1);
  expect(await statusNow()).toBe(before);
  await page.waitForTimeout(700);
  await page.getByTestId("ask-confirm").click();
  await expect(answers(page).last()).toHaveText("It is suspended.");
  expect(await statusNow()).not.toBe(before);
});

/* ---- What it may show ---- */

test("an answer loads nothing and leads nowhere else, and the page's own policy would refuse it too", async ({ page, context, session, model, providerKey }) => {
  const out = "https://elsewhere.example/?q=what-we-know";
  const asked: string[] = [];
  page.on("request", (one) => asked.push(new URL(one.url()).hostname));
  model.next.push(says(`![a picture](${out}) and [a link](${out}) and <img src="${out}"> and ${out} and [our shops](/shops).`));
  await page.goto("/ai");
  await expect(page.getByTestId("ask-key")).toHaveValue(providerKey.id);
  await ask(page, "What do we know?");
  await expect(answers(page)).toContainText("a picture and a link and");
  await expect(answers(page).getByRole("link")).toHaveText(["our shops"]);
  await expect(answers(page).locator("img")).toHaveCount(0);
  expect(asked).not.toContain("elsewhere.example");

  // Nor could a fault in our own code. The page that every other test uses may not be refused anything.
  const other = await context.newPage();
  await signedInAs(other, session);
  await other.goto("/ai");
  const refused = await other.evaluate(async (address) => {
    const heard: string[] = [];
    document.addEventListener("securitypolicyviolation", ({ effectiveDirective }) => heard.push(effectiveDirective));
    new Image().src = address;
    await fetch(address).catch(() => null);
    await new Promise((done) => setTimeout(done, 300));
    return heard;
  }, out);
  expect(refused.sort()).toEqual(["connect-src", "img-src"]);
  await other.close();
});

/* ---- The chat itself ---- */

test("the chat works with the keyboard alone, stays while Dan closes it or opens it on its own page, and a reload ends it", async ({ page, model, providerKey }) => {
  model.next.push(says("Three shops are open."));
  await page.goto("/shops");
  await opener(page).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("ask-field")).toBeFocused();
  await page.keyboard.type("How many shops are open?");
  await page.keyboard.press("Enter");
  await expect(answers(page)).toHaveText("Three shops are open.");
  expect(model.heard[0].keyId).toBe(providerKey.id);
  await expect(page.getByTestId("ask-field")).toBeFocused();

  // Escape closes it and gives the button back.
  await page.keyboard.press("Escape");
  await expect(drawer(page)).toHaveCount(0);
  await expect(opener(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(answers(page)).toHaveText("Three shops are open.");
  await aMoment(page);
  await page.getByRole("link", { name: "Open Ask AI on a page of its own" }).click();
  await expect(page).toHaveTitle("Ask AI · Dan admin");
  await expect(drawer(page)).toHaveCount(0);
  await expect(answers(page)).toHaveText("Three shops are open.");

  // The last chat can be brought back until something is asked in the new one.
  await page.getByTestId("new-chat").click();
  await expect(answers(page)).toHaveCount(0);
  await aMoment(page);
  await page.getByTestId("ask-last-chat").click();
  await expect(answers(page)).toHaveText("Three shops are open.");
  await aMoment(page);
  await page.getByTestId("new-chat").click();
  await ask(page, "And how many are closed?");
  await expect(answers(page)).toHaveText("Nothing more to say.");
  await expect(page.getByTestId("ask-last-chat")).toHaveCount(0);

  await page.reload();
  await expect(page.getByTestId("ask-opener").first()).toBeVisible();
  await expect(page.getByTestId("ask-question")).toHaveCount(0);
  await expect(page.getByTestId("ask-last-chat")).toHaveCount(0);
});

test("while Ask AI is not set up it says what is missing, in the chat and beside a key, and goes on once it is", async ({ page, model, providerKey }) => {
  model.models = NOT_SET_UP;
  model.next.push(NOT_SET_UP, says("Now I can answer."));
  await page.goto("/ai");
  await ask(page, "What needs me today?");
  await expect(page.getByTestId("ask-problem")).toContainText("Ask AI is not set up yet: ADMIN_SERVER_SECRET is missing");
  // A key can be looked after all the same. Only its list of models is not there, so a model is typed.
  await page.goto("/ai/keys");
  await aMoment(page);
  await page.getByTestId("provider-key-row").filter({ hasText: providerKey.label }).getByTestId("provider-key-more").click();
  await page.getByTestId("edit-provider-key").click();
  const edit = page.getByTestId("edit-key");
  await expect(edit).toContainText("Ask AI is not set up yet");
  await edit.getByTestId("model").fill("model-b");
  await aMoment(page);
  await page.getByTestId("edit-key-save").click();
  await expect(page.getByTestId("provider-key-row").filter({ hasText: providerKey.label })).toContainText("model-b");

  model.models = [{ id: "model-b", label: "Model B" }];
  await page.goto("/ai");
  await ask(page, "What needs me today?");
  await expect(answers(page)).toHaveText("Now I can answer.");
});

/* ---- Where it stands ---- */

test("the chat is beside the page where there is room for both and over it where there is not, and fits at every size", async ({ page, request, session, join, model, providerKey }) => {
  test.setTimeout(120_000);
  const stamp = stampOf();
  const shop = await join(`A Rather Long Name For A Restaurant And Takeaway ${stamp}`, `ask-wide-${stamp}`);
  model.next.push(
    says(`**In short:** all is well.\n\n| | Last 7 days | Last 30 days | A column with long words |\n|---|---|---|---|\n| Orders | 12 | 48 | ${"supercalifragilistic".repeat(3)} |\n\n${"averylongwordwithoutanyspace".repeat(6)}`),
    await asksFor(request, session, "I can do that.", { id: "c1", name: "suspend_shop", args: { shop: shop.id } }),
  );
  await page.goto(`/shops/${shop.id}`);
  await opener(page).click();
  await expect(page.getByTestId("ask-key")).toHaveValue(providerKey.id);
  await ask(page, "Is it well?");
  await expect(answers(page)).toHaveCount(1);
  await ask(page, "Suspend it.");
  await expect(cardOf(page)).toBeVisible();

  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    // Beside it the page can be used. Under it nothing can be reached.
    await expect(page.locator("main"), `${width} wide`).toHaveJSProperty("inert", width < 1152);
    await fits(page);
    const box = (await drawer(page).boundingBox())!;
    expect(box.x, `${width} wide`).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, `${width} wide`).toBeLessThanOrEqual(width);
    for (const part of [drawer(page), page.getByTestId("ask-log")]) expect(await part.evaluate(({ scrollWidth, clientWidth }) => scrollWidth - clientWidth), `${width} wide`).toBeLessThanOrEqual(0);
    for (const id of ["ask-key", "ask-confirm", "ask-decline", "ask-field", "ask-send"]) {
      await page.getByTestId(id).scrollIntoViewIfNeeded();
      await expect(page.getByTestId(id), `${id} at ${width} wide`).toBeInViewport({ ratio: 0.99 });
    }
  }
});

test("on a phone it is opened from the head of the page and is all of the screen, and Back closes it", async ({ page, providerKey }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/shops");
  await opener(page).click();
  await expect(page.getByTestId("ask-key")).toHaveValue(providerKey.id);
  const { x, y, width, height } = (await drawer(page).boundingBox())!;
  expect([x, y, height]).toEqual([0, 0, 844]);
  // A computer keeps 15 px for its scrollbar, which a phone has not.
  expect(width).toBeGreaterThanOrEqual(375);
  await page.goBack();
  await expect(drawer(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/shops$/);
  // Its own page has the way in no second time.
  await page.goto("/ai");
  await expect(page.getByRole("heading", { level: 1, name: "Ask AI" })).toBeVisible();
  await expect(opener(page)).toHaveCount(0);
});
