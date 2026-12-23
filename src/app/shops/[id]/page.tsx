"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { closeShop, draftShopMenuCsv, getShop, MAX_MENU_CSV_BYTES, MCP_URL, removeShop, reopenShop, resetLink, resetSquare, resetStripe, resetUber, setDeal, setPlan, type MenuDraft, type Shop } from "@/lib/api";
import { basisPoints, dealText, emailDeliveryWords, money, orderLabel, pence, planWords, removeConfirmed, statusTone, statusWords, when } from "@/lib/format";
import { ActionButton } from "@/components/action";
import { OpenAsOwner } from "@/components/open-as-owner";
import { Button, PageTitle, Pill, Problem } from "@/components/ui";
import { UsageSection } from "@/components/usage";
import { useLoad } from "@/components/use-load";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[11rem_minmax(0,1fr)] gap-3 py-1.5 text-sm">
      <dt className="text-ink-soft">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Section({ title, children, testId }: { title: string; children: React.ReactNode; testId?: string }) {
  return (
    <section className="border border-rule bg-paper-raised p-4" data-testid={testId}>
      <h2 className="mb-2 font-display text-lg font-medium">{title}</h2>
      {children}
    </section>
  );
}

export default function ShopPage() {
  const { id } = useParams<{ id: string }>();
  const shopId = decodeURIComponent(id);
  const { data, problem, reload, admin } = useLoad((token) => getShop(token, shopId), shopId);
  const shop = data?.shop;
  const [resetFor, setResetFor] = useState<string | null>(null);
  const resetIssued = shop ? resetFor === shop.id : false;
  // Remove for good (DAN-160): what Dan typed to confirm, the shop's address name.
  const [typed, setTyped] = useState("");
  const router = useRouter();
  return (
    <>
      <p className="mb-2 text-sm">
        {/* A demo shop (DAN-105) is listed on its own page, not in the shop list. */}
        {shop?.status === "demo" ? (
          <Link href="/demos" className="underline">
            ← Demo shops
          </Link>
        ) : (
          <Link href="/shops" className="underline">
            ← Shops
          </Link>
        )}
      </p>
      <Problem>{problem}</Problem>
      {shop ? (
        <>
          <PageTitle title={shop.name} lede={shop.addressName ?? shop.id} />
          <div className="grid gap-4 lg:grid-cols-2">
            <Section title="Shop" testId="shop-details">
              <dl>
                <Row label="Status">
                  <Pill tone={statusTone(shop)} testId="shop-status">
                    {statusWords(shop)}
                  </Pill>
                  {/* A test shop (DAN-160): real, but left out of the counts. */}
                  {shop.test ? (
                    <span className="ml-1">
                      <Pill tone="warn" testId="shop-test">
                        Test
                      </Pill>
                    </span>
                  ) : null}
                </Row>
                {/* The owner's own open and closed (DAN-88), apart from Dan's suspension above. */}
                <Row label="Orders">
                  {shop.takingOrders === true || shop.takingOrders === false ? (
                    <Pill tone={shop.takingOrders ? "good" : "warn"} testId="shop-taking-orders">
                      {shop.takingOrders ? "taking orders" : "closed by the owner"}
                    </Pill>
                  ) : (
                    "-"
                  )}
                </Row>
                <Row label="Id">
                  <span className="font-mono">{shop.id}</span>
                </Row>
                <Row label="Address name">{shop.addressName ?? "-"}</Row>
                <Row label="Own domains">{shop.domains.length ? shop.domains.join(", ") : "-"}</Row>
                <Row label="Owner">{shop.ownerEmail ?? "-"}</Row>
                <Row label="Joined">{when(shop.createdAt)}</Row>
                <Row label="Orders today">{shop.ordersToday}</Row>
                {/* Dan Basic or Dan Pro (DAN-109). Pro unlocks every Pro feature; none is built yet. */}
                <Row label="Plan">
                  <Pill tone={shop.plan === "PRO" ? "good" : "quiet"} testId="shop-plan">
                    {planWords(shop.plan)}
                  </Pill>
                </Row>
              </dl>
              <div className="mt-3 flex flex-wrap gap-2">
                {/* Support (DAN-62): for every shop Dan has not suspended. The cloud says if it refuses. */}
                {shop.status !== "closed" ? <OpenAsOwner token={admin.token} shop={shop} /> : null}
                {shop.ownerEmail && shop.status === "open" ? (
                  <ActionButton
                    label={resetIssued ? "Send again" : "Reset link"}
                    title={resetIssued ? `Send another password-reset link for ${shop.name}` : `A password-reset link for ${shop.name}`}
                    body={
                      resetIssued ? (
                        <p>
                          Makes a new link that works once, for 24 hours, for {shop.ownerEmail} to choose a new password. The cloud emails it when email sending is set up. The earlier link stops working. Anyone with the new link can take over the
                          shop: check it is really them.
                        </p>
                      ) : (
                        <p>
                          Makes a link that works once, for 24 hours, for {shop.ownerEmail} to choose a new password. The cloud emails it when email sending is set up, and the link is shown here either way. Anyone with it can take over the shop:
                          check it is really them, and send it only to them. Any earlier reset link for them stops working.
                        </p>
                      )
                    }
                    confirm={resetIssued ? "Send again" : "Make the link"}
                    run={async () => {
                      const made = await resetLink(admin.token, shop.id);
                      return { label: "Reset link", value: made.link, note: `For ${made.email}. Works once, for 24 hours.`, delivery: emailDeliveryWords(made.emailDelivery) };
                    }}
                    onDone={() => setResetFor(shop.id)}
                    testId="reset-link"
                  />
                ) : null}
                <ActionButton
                  label={shop.plan === "PRO" ? "Move to Dan Basic" : "Move to Dan Pro"}
                  title={shop.plan === "PRO" ? `Move ${shop.name} to Dan Basic?` : `Move ${shop.name} to Dan Pro?`}
                  body={
                    <p>
                      {shop.plan === "PRO"
                        ? "Its Pro features lock again at once. Nothing is charged or refunded: Pro has no price yet."
                        : "Every Pro feature unlocks for it at once. Nothing is charged: Pro has no price yet, and its features say Coming soon until each is built."}
                    </p>
                  }
                  confirm={shop.plan === "PRO" ? "Move to Dan Basic" : "Move to Dan Pro"}
                  run={async () => void (await setPlan(admin.token, shop.id, shop.plan === "PRO" ? "BASIC" : "PRO"))}
                  onDone={reload}
                  testId="change-plan"
                />
                {shop.status === "open" ? (
                  <ActionButton
                    label="Suspend shop"
                    variant="danger"
                    title={`Suspend ${shop.name}?`}
                    body={<p>Its ordering address and sign-in stop at once. Its data stays, and it can be restored. This is Dan&apos;s action, not the owner&apos;s open and closed.</p>}
                    confirm={`Yes, suspend ${shop.name}`}
                    run={async () => void (await closeShop(admin.token, shop.id))}
                    onDone={reload}
                    testId="close-shop"
                  />
                ) : shop.status === "closed" ? (
                  <ActionButton label="Restore shop" title={`Restore ${shop.name}?`} body={<p>Its address and sign-in work again.</p>} confirm="Restore" run={async () => void (await reopenShop(admin.token, shop.id))} onDone={reload} testId="reopen-shop" />
                ) : null}
                {/* Remove for good (DAN-160): a real or test shop, once Dan types its address name. A demo is removed on the Demo shops page. */}
                {shop.status !== "demo" ? (
                  <ActionButton
                    label="Remove for good"
                    variant="danger"
                    title={`Remove ${shop.name} for good?`}
                    body={
                      <>
                        <p>
                          Deletes the shop and everything in it: its menu, orders, settings and photos, its unused links and its AI sign-ins. Its owner can no longer sign in, and its address name is free again. Its terms acceptances stay, and the removal is in
                          the activity log. This cannot be undone.
                        </p>
                        {shop.cards.stripeConnected ? <p className="mt-2">Its Stripe account is not closed: remove it in Stripe if it should go too.</p> : null}
                        {shop.domains.length ? <p className="mt-2">Its own domains ({shop.domains.join(", ")}) stay in Vercel: take them out there.</p> : null}
                        <label className="mt-3 block">
                          Type <span className="font-mono">{shop.addressName ?? shop.id}</span> to confirm
                          <input
                            className="mt-1 block w-full border border-rule bg-paper px-2 py-1.5 font-mono"
                            value={typed}
                            onChange={(e) => setTyped(e.target.value)}
                            name="confirmAddressName"
                            autoComplete="off"
                            data-testid="remove-shop-typed"
                          />
                        </label>
                      </>
                    }
                    confirm={`Remove ${shop.name}`}
                    ready={removeConfirmed(shop, typed)}
                    run={async () => void (await removeShop(admin.token, shop.id, typed))}
                    onDone={() => router.push("/shops")}
                    testId="remove-shop"
                  />
                ) : null}
              </div>
            </Section>

            <CardsSection shop={shop} token={admin.token} reload={reload} />
            <UsageSection shop={shop} />
            {shop.status !== "closed" ? <MenuDraftSection shop={shop} token={admin.token} /> : null}

            <Section title="Recent orders" testId="recent-orders">
              {data.recentOrders.length === 0 ? (
                <p className="text-sm text-ink-soft">No orders yet.</p>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="text-xs text-ink-soft uppercase">
                    <tr>
                      <th className="py-1">Order</th>
                      <th>When</th>
                      <th>Status</th>
                      <th>How</th>
                      <th className="text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule">
                    {data.recentOrders.map((order) => (
                      <tr key={`${order.number}-${order.createdAt}`}>
                        <td className="py-1 font-display">{orderLabel(order.number)}</td>
                        <td className="text-xs">{when(order.createdAt)}</td>
                        <td>{order.status}</td>
                        <td className="text-xs">
                          {order.source} · {order.fulfilment} · {order.payment}
                        </td>
                        <td className="text-right">{money(order.totalPence)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Section>
          </div>
        </>
      ) : problem ? null : (
        <p className="text-ink-soft">Loading…</p>
      )}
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
  const [problem, setProblem] = useState<string | null>(null);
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
    <label className="text-sm">
      {label}
      <input className="mt-1 block w-full border border-rule bg-paper px-2 py-1.5" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} name={key} />
      <span className="text-xs text-ink-soft">{hint}</span>
    </label>
  );
  return (
    <Section title="Card payments and deal" testId="cards">
      <dl>
        <Row label="Stripe">{cards.stripeReady ? "Connected and ready" : cards.stripeConnected ? "Onboarding not finished" : "Not connected"}</Row>
        {onSquare || cards.squareConnected ? (
          <Row label="Square">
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
          </Row>
        ) : null}
        <Row label="Terms accepted">{cards.termsAccepted ?? "-"}</Row>
        <Row label="Deal accepted">{dealText(cards.acceptedDeal)}</Row>
        <Row label="Own deal">{cards.ownDeal ? dealText(cards.ownDeal) : "None: the standard deal from Stripe"}</Row>
        <Row label="Uber Direct">
          <span data-testid="uber-state">{shop.uberConnected ? "Connected" : "Not connected"}</span>
        </Row>
      </dl>
      {stripeReset || squareReset || uberReset ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {stripeReset ? (
            <ActionButton
              label="Reset Stripe connection"
              variant="danger"
              title={`Reset ${shop.name}'s Stripe connection?`}
              body={
                <p>
                  Dan forgets this shop&apos;s Stripe account, so the owner connects again from the start under Settings, Integrations. Customers cannot pay by card at this shop until they do. Nothing is deleted at Stripe, and the terms and deal
                  the owner accepted stay accepted.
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
              variant="danger"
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
              variant="danger"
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
      <details className="mt-3">
        <summary className="cursor-pointer font-display text-sm font-medium">Give this shop its own deal</summary>
        <div className="mt-3 grid grid-cols-2 gap-3">
          {field("percent", "Percent", "e.g. 0.5")}
          {field("fixed", "Fixed, £", "e.g. 0.10")}
          {field("cap", "Cap, £", "e.g. 1.00")}
          {field("free", "First card orders free", "ever; usually 0")}
          {field("offerOrders", "Free card orders a month", "launch offer; 0 for none")}
          {field("offerMonths", "For months", "from joining; 0 for none")}
        </div>
        <Problem>{problem}</Problem>
        <div className="mt-3">
          <ActionButton
            label="Set this deal"
            variant="ink"
            disabled={!deal}
            title={`Set ${shop.name}'s own deal?`}
            body={
              <p>
                {deal ? dealText(deal) : ""}. The owner is asked to accept it under Settings, Subscription; until then the deal they accepted applies.
              </p>
            }
            confirm="Set the deal"
            run={async () => {
              setProblem(null);
              if (!deal) throw new Error("Check the numbers.");
              await setDeal(token, shop.id, deal);
            }}
            onDone={reload}
            testId="set-deal"
          />
        </div>
      </details>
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
      <p className="text-sm text-ink-soft">
        A CSV in Dan&apos;s menu columns becomes a draft on the shop&apos;s Menu page, matched against its menu. The owner checks it and publishes it: nothing reaches customers until they do. For a photo, PDF or web page, read it with Claude Code
        and the admin MCP&apos;s <span className="font-mono">draft_shop_menu</span> ({MCP_URL}).
      </p>
      <label className="mt-3 block text-sm">
        CSV file
        <input key={inputKey} type="file" accept=".csv,text/csv" className="mt-1 block w-full border border-rule bg-paper px-2 py-1.5" onChange={(event) => pick(event.target.files?.[0] ?? null)} data-testid="menu-draft-csv" />
        <span className="text-xs text-ink-soft">Columns: number, name_en, name_zh, price, category_en, category_zh, allergens, description_en, includes, sold_out. Up to 1 MB.</span>
      </label>
      <Problem>{problem}</Problem>
      {saved ? (
        <p className="mt-3 border-l-4 border-ok bg-paper px-3 py-2 text-sm" role="status" data-testid="menu-draft-saved">
          {saved.summary} The owner publishes it on the Menu page.
        </p>
      ) : null}
      <div className="mt-3">
        <Button variant="ink" disabled={!file || busy} onClick={() => void save()} data-testid="menu-draft-save">
          {busy ? "Saving…" : "Save as a draft"}
        </Button>
      </div>
    </Section>
  );
}
