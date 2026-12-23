"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { closeShop, draftShopMenuCsv, getShop, MAX_MENU_CSV_BYTES, MCP_URL, removeShop, reopenShop, resetLink, resetSquare, resetStripe, resetUber, setDeal, setPlan, type MenuDraft, type Order, type Shop } from "@/lib/api";
import { basisPoints, dealText, emailDeliveryWords, money, orderLabel, pence, planWords, removeConfirmed, statusTone, statusWords, when } from "@/lib/format";
import { ActionButton, ActionMenu, type Action } from "./action";
import { BackIcon } from "./icons";
import { OpenAsOwner } from "./open-as-owner";
import { Button, Fact, Folded, Loading, PageTitle, Pill, Problem, Section, TextField } from "./ui";
import { UsageSection } from "./usage";
import { useLoad } from "./use-load";

export function ShopView({ shopId }: { shopId: string }) {
  const { data, problem, reload, admin } = useLoad((token) => getShop(token, shopId), shopId);
  const shop = data?.shop;
  // A demo shop (DAN-105) is listed on its own page, not in the shop list.
  const back = shop?.status === "demo" ? { href: "/demos", label: "Demo shops" } : { href: "/shops", label: "Shops" };
  return (
    <>
      <Link href={back.href} className="-ml-1.5 mb-2 inline-flex min-h-control items-center gap-1 rounded-control pr-3 font-medium text-ink-soft hover:text-ink">
        <BackIcon />
        {back.label}
      </Link>
      <Problem>{problem}</Problem>
      {shop ? (
        <>
          <PageTitle
            title={shop.name}
            tags={
              <>
                <Pill tone={statusTone(shop)} testId="shop-status">
                  {statusWords(shop)}
                </Pill>
                {/* A test shop (DAN-160): real, but left out of the counts. */}
                {shop.test ? (
                  <Pill tone="warn" testId="shop-test">
                    Test
                  </Pill>
                ) : null}
              </>
            }
            lede={<span className="font-mono text-base wrap-anywhere">{shop.addressName ?? shop.id}</span>}
            action={<ShopActions shop={shop} token={admin.token} reload={reload} />}
          />
          <div className="grid items-start gap-5 lg:grid-cols-2">
            <Section title="Shop" testId="shop-details">
              <dl>
                {/* The owner's own open and closed (DAN-88), apart from Dan's suspension above. */}
                <Fact label="Orders">
                  {shop.takingOrders === true || shop.takingOrders === false ? (
                    <Pill tone={shop.takingOrders ? "ok" : "warn"} testId="shop-taking-orders">
                      {shop.takingOrders ? "Taking orders" : "Closed by the owner"}
                    </Pill>
                  ) : (
                    "-"
                  )}
                </Fact>
                {/* Dan Basic or Dan Pro (DAN-109). Pro unlocks every Pro feature. */}
                <Fact label="Plan">
                  <Pill tone={shop.plan === "PRO" ? "ok" : "quiet"} testId="shop-plan">
                    {planWords(shop.plan)}
                  </Pill>
                </Fact>
                <Fact label="Owner">{shop.ownerEmail ?? "-"}</Fact>
                <Fact label="Joined">{when(shop.createdAt)}</Fact>
                <Fact label="Orders today">{shop.ordersToday}</Fact>
                <Fact label="Own domains">{shop.domains.length ? shop.domains.join(", ") : "-"}</Fact>
                <Fact label="Id">
                  <span className="font-mono text-sm">{shop.id}</span>
                </Fact>
              </dl>
            </Section>

            <CardsSection shop={shop} token={admin.token} reload={reload} />
            <UsageSection shop={shop} />
            {shop.status !== "closed" ? <MenuDraftSection shop={shop} token={admin.token} /> : null}

            <Section title="Recent orders" testId="recent-orders">
              {data.recentOrders.length === 0 ? (
                <p className="text-ink-soft">{shop.name} has no orders yet.</p>
              ) : (
                <ul className="list-tile">
                  {data.recentOrders.map((order) => (
                    <RecentOrder key={`${order.number}-${order.createdAt}`} order={order} />
                  ))}
                </ul>
              )}
            </Section>
          </div>
        </>
      ) : problem ? null : (
        <Loading />
      )}
    </>
  );
}

function RecentOrder({ order }: { order: Order }) {
  return (
    <li className="py-2.5">
      <div className="flex items-baseline justify-between gap-3 font-semibold tabular-nums">
        <span>{orderLabel(order.number)}</span>
        <span>{money(order.totalPence)}</span>
      </div>
      <p className="type-hint text-ink-soft">
        {when(order.createdAt)} · {order.status} · {order.source} · {order.fulfilment} · {order.payment}
      </p>
    </li>
  );
}

/**
 * What Dan can do with a shop. What stops it or takes it away (Suspend,
 * Remove for good) is in the More menu, a press further away (DAN-226).
 */
function ShopActions({ shop, token, reload }: { shop: Shop; token: string; reload: () => void }) {
  const router = useRouter();
  const [resetFor, setResetFor] = useState<string | null>(null);
  const resetIssued = resetFor === shop.id;
  // Remove for good (DAN-160): what Dan typed to confirm, the shop's address name.
  const [typed, setTyped] = useState("");
  const toBasic = shop.plan === "PRO";
  const away: Action[] = [];
  if (shop.status === "open") {
    away.push({
      label: "Suspend shop",
      danger: true,
      title: `Suspend ${shop.name}?`,
      body: <p>Its ordering address and sign-in stop at once. Its data stays, and it can be restored. This is Dan&apos;s action, not the owner&apos;s open and closed.</p>,
      confirm: `Yes, suspend ${shop.name}`,
      run: async () => void (await closeShop(token, shop.id)),
      onDone: reload,
      testId: "close-shop",
    });
  }
  // Remove for good (DAN-160): a real or test shop, once Dan types its address name. A demo is removed on the Demo shops page.
  if (shop.status !== "demo") {
    away.push({
      label: "Remove for good",
      danger: true,
      title: `Remove ${shop.name} for good?`,
      body: (
        <>
          <p>
            Deletes the shop and everything in it: its menu, orders, settings and photos, its unused links and its AI sign-ins. Its owner can no longer sign in, and its address name is free again. Its terms acceptances stay, and the removal is in the
            activity log. This cannot be undone.
          </p>
          {shop.cards.stripeConnected ? <p>Its Stripe account is not closed: remove it in Stripe if it should go too.</p> : null}
          {shop.domains.length ? <p>Its own domains ({shop.domains.join(", ")}) stay in Vercel: take them out there.</p> : null}
          <TextField label={`Type ${shop.addressName ?? shop.id} to confirm`} mono value={typed} onChange={(e) => setTyped(e.target.value)} name="confirmAddressName" autoComplete="off" autoCapitalize="none" spellCheck={false} data-testid="remove-shop-typed" />
        </>
      ),
      confirm: `Remove ${shop.name}`,
      ready: removeConfirmed(shop, typed),
      run: async () => void (await removeShop(token, shop.id, typed)),
      onDone: () => router.push("/shops"),
      testId: "remove-shop",
    });
  }
  return (
    <>
      {/* Support (DAN-62): for every shop Dan has not suspended. The cloud says if it refuses. */}
      {shop.status !== "closed" ? <OpenAsOwner token={token} shop={shop} /> : null}
      {shop.status === "closed" ? (
        <ActionButton
          label="Restore shop"
          variant="accent"
          title={`Restore ${shop.name}?`}
          body={<p>Its address and sign-in work again.</p>}
          confirm="Restore"
          run={async () => void (await reopenShop(token, shop.id))}
          onDone={reload}
          testId="reopen-shop"
        />
      ) : null}
      {shop.ownerEmail && shop.status === "open" ? (
        <ActionButton
          label={resetIssued ? "Send again" : "Reset link"}
          title={resetIssued ? `Send another password-reset link for ${shop.name}` : `A password-reset link for ${shop.name}`}
          body={
            resetIssued ? (
              <p>
                Makes a new link that works once, for 24 hours, for {shop.ownerEmail} to choose a new password. The cloud emails it when email sending is set up. The earlier link stops working. Anyone with the new link can take over the shop: check it is
                really them.
              </p>
            ) : (
              <p>
                Makes a link that works once, for 24 hours, for {shop.ownerEmail} to choose a new password. The cloud emails it when email sending is set up, and the link is shown here either way. Anyone with it can take over the shop: check it is really
                them, and send it only to them. Any earlier reset link for them stops working.
              </p>
            )
          }
          confirm={resetIssued ? "Send again" : "Make the link"}
          run={async () => {
            const made = await resetLink(token, shop.id);
            return { label: "Reset link", value: made.link, note: `For ${made.email}. Works once, for 24 hours.`, delivery: emailDeliveryWords(made.emailDelivery) };
          }}
          onDone={() => setResetFor(shop.id)}
          testId="reset-link"
        />
      ) : null}
      <ActionButton
        label={toBasic ? "Move to Dan Basic" : "Move to Dan Pro"}
        title={toBasic ? `Move ${shop.name} to Dan Basic?` : `Move ${shop.name} to Dan Pro?`}
        body={
          <p>
            {toBasic
              ? "Its Pro features lock again at once. Nothing is charged or refunded: Pro has no price yet."
              : "Every Pro feature unlocks for it at once. Nothing is charged: Pro has no price yet, and its features say Coming soon until each is built."}
          </p>
        }
        confirm={toBasic ? "Move to Dan Basic" : "Move to Dan Pro"}
        run={async () => void (await setPlan(token, shop.id, toBasic ? "BASIC" : "PRO"))}
        onDone={reload}
        testId="change-plan"
      />
      <ActionMenu label={`More for ${shop.name}`} actions={away} />
    </>
  );
}

function CardsSection({ shop, token, reload }: { shop: Shop; token: string; reload: () => void }) {
  const cards = shop.cards;
  const start = cards.ownDeal ?? cards.acceptedDeal;
  // Resets (DAN-61): each shows only when there is something to reset. Uber Direct's, like support, for every shop Dan has not suspended.
  const stripeReset = shop.status !== "demo" && cards.stripeConnected;
  const onSquare = cards.till === "square";
  const squareReset = shop.status !== "demo" && cards.squareConnected;
  const uberReset = shop.status !== "closed" && shop.uberConnected === true;
  const [form, setForm] = useState({
    percent: start ? String(start.percentBp / 100) : "",
    fixed: start ? (start.fixedPence / 100).toFixed(2) : "",
    cap: start ? (start.capPence / 100).toFixed(2) : "",
    free: start ? String(start.freeCardOrders) : "0",
    offerOrders: start ? String(start.offerOrdersPerMonth) : "0",
    offerMonths: start ? String(start.offerMonths) : "0",
  });
  const deal = (() => {
    const percentBp = basisPoints(form.percent);
    const fixedPence = pence(form.fixed);
    const capPence = pence(form.cap);
    const whole = (v: string) => (/^\d{1,6}$/.test(v.trim()) ? Number(v.trim()) : null);
    const [freeCardOrders, offerOrdersPerMonth, offerMonths] = [whole(form.free), whole(form.offerOrders), whole(form.offerMonths)];
    if (percentBp === null || fixedPence === null || capPence === null || freeCardOrders === null || offerOrdersPerMonth === null || offerMonths === null) return null;
    return { percentBp, fixedPence, capPence, freeCardOrders, offerOrdersPerMonth, offerMonths };
  })();
  const field = (key: keyof typeof form, label: string, hint: string) => (
    <TextField label={label} hint={hint} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} name={key} inputMode={key === "free" || key.startsWith("offer") ? "numeric" : "decimal"} autoComplete="off" />
  );
  return (
    <Section title="Card payments and deal" testId="cards">
      <dl>
        <Fact label="Stripe">{cards.stripeReady ? "Connected and ready" : cards.stripeConnected ? "Onboarding not finished" : "Not connected"}</Fact>
        {onSquare || cards.squareConnected ? (
          <Fact label="Square">
            <span data-testid="square-state">
              {!onSquare
                ? "Connected, but not its POS: cards go through Stripe"
                : cards.squareReady
                  ? "Connected and ready: cards go here, not to Stripe"
                  : !cards.squareConnected
                    ? "Chosen as its POS, not connected"
                    : cards.termsAccepted
                      ? "Connected, no location picked yet"
                      : "Connected, waiting for the terms"}
            </span>
          </Fact>
        ) : null}
        <Fact label="Terms accepted">{cards.termsAccepted ?? "-"}</Fact>
        <Fact label="Deal accepted">{dealText(cards.acceptedDeal)}</Fact>
        <Fact label="Own deal">{cards.ownDeal ? dealText(cards.ownDeal) : "None: the standard deal from Stripe"}</Fact>
        <Fact label="Uber Direct">
          <span data-testid="uber-state">{shop.uberConnected ? "Connected" : "Not connected"}</span>
        </Fact>
      </dl>
      {stripeReset || squareReset || uberReset ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {stripeReset ? (
            <ActionButton
              label="Reset Stripe connection"
              danger
              title={`Reset ${shop.name}'s Stripe connection?`}
              body={
                <p>
                  Dan forgets this shop&apos;s Stripe account, so the owner connects again from the start under Settings, Integrations. Customers cannot pay by card at this shop until they do. Nothing is deleted at Stripe, and the terms and deal the
                  owner accepted stay accepted.
                </p>
              }
              confirm="Yes, reset Stripe"
              run={async () => void (await resetStripe(token, shop.id))}
              onDone={reload}
              testId="reset-stripe"
            />
          ) : null}
          {squareReset ? (
            <ActionButton
              label="Reset Square connection"
              danger
              title={`Reset ${shop.name}'s Square connection?`}
              body={
                <p>
                  Ends Dan&apos;s access to this shop&apos;s Square account and forgets it, so the owner connects again under Settings, Integrations.{onSquare ? " Customers cannot pay by card at this shop until they do." : ""} Payments and orders already
                  on Square stay there. A refund still to be made on Square then has to be made in Square by the shop.
                </p>
              }
              confirm="Yes, reset Square"
              run={async () => void (await resetSquare(token, shop.id))}
              onDone={reload}
              testId="reset-square"
            />
          ) : null}
          {uberReset ? (
            <ActionButton
              label="Reset Uber Direct"
              danger
              title={`Reset ${shop.name}'s Uber Direct?`}
              body={<p>Dan forgets this shop&apos;s Uber Direct keys and switches courier delivery off, so customers are no longer offered it. The owner enters the keys again under Settings, Integrations.</p>}
              confirm="Yes, reset Uber Direct"
              run={async () => void (await resetUber(token, shop.id))}
              onDone={reload}
              testId="reset-uber"
            />
          ) : null}
        </div>
      ) : null}
      <div className="mt-2 -mb-2">
        <Folded summary="Give this shop its own deal">
          <div className="mt-2 grid grid-cols-2 gap-4">
            {field("percent", "Percent", "Such as 0.5")}
            {field("fixed", "Fixed, £", "Such as 0.10")}
            {field("cap", "At most, £", "Such as 1.00")}
            {field("free", "First orders free", "Paid online, ever. Usually 0")}
            {field("offerOrders", "Free orders a month", "The launch offer. 0 for none")}
            {field("offerMonths", "For how many months", "From joining. 0 for none")}
          </div>
          <div className="mt-4 mb-2">
            <ActionButton
              label="Set this deal"
              disabled={!deal}
              title={`Set ${shop.name}'s own deal?`}
              body={<p>{deal ? dealText(deal) : ""}. The owner is asked to accept it under Settings, Account, Dan Plan; until then the deal they accepted applies.</p>}
              confirm="Set the deal"
              run={async () => {
                if (!deal) throw new Error("Check the numbers.");
                await setDeal(token, shop.id, deal);
              }}
              onDone={reload}
              testId="set-deal"
            />
          </div>
        </Folded>
      </div>
    </Section>
  );
}

/**
 * A menu draft for the shop (RK, 7 Dec 2026, DAN-144): a CSV in Dan's menu
 * columns, saved as a draft. The owner checks it and publishes it on the
 * dashboard's Menu page. A photo or PDF is read with Dan's Claude Code and
 * the admin MCP's draft_shop_menu; nothing here calls an AI.
 */
function MenuDraftSection({ shop, token }: { shop: Shop; token: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState<MenuDraft | null>(null);
  const [inputKey, setInputKey] = useState(0);
  const pick = (chosen: File | null) => {
    setProblem(null);
    setSaved(null);
    if (chosen && chosen.size > MAX_MENU_CSV_BYTES) {
      setFile(null);
      setProblem("That file is over 1 MB.");
      return;
    }
    setFile(chosen);
  };
  const save = async () => {
    if (!file || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      setSaved(await draftShopMenuCsv(token, shop.id, await file.text(), file.name));
      setFile(null);
      setInputKey((key) => key + 1);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "The draft was not saved.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section title="Menu draft" testId="menu-draft">
      <p className="text-ink-soft">
        A CSV in Dan&apos;s menu columns becomes a draft on the shop&apos;s Menu page, matched against its menu. The owner checks it and publishes it: nothing reaches customers until they do. For a photo, PDF or web page, read it with Claude Code and the
        admin MCP&apos;s <span className="font-mono text-sm">draft_shop_menu</span> (<span className="font-mono text-sm wrap-anywhere">{MCP_URL}</span>).
      </p>
      <TextField
        key={inputKey}
        className="mt-4"
        label="CSV file"
        hint={<span className="wrap-anywhere">Columns: number, name_en, name_zh, price, category_en, category_zh, allergens, description_en, includes, sold_out. Up to 1 MB.</span>}
        type="file"
        accept=".csv,text/csv"
        onChange={(event) => pick(event.target.files?.[0] ?? null)}
        data-testid="menu-draft-csv"
      />
      <Problem>{problem}</Problem>
      {saved ? (
        <p className="mt-3 notice-ok" role="status" data-testid="menu-draft-saved">
          {saved.summary} The owner publishes it on the Menu page.
        </p>
      ) : null}
      <div className="mt-4">
        <Button disabled={!file || busy} onClick={() => void save()} data-testid="menu-draft-save">
          {busy ? "Saving…" : "Save as a draft"}
        </Button>
      </div>
    </Section>
  );
}
