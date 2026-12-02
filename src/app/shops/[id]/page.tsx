"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { closeShop, getShop, openSupport, reopenShop, resetLink, resetStripe, resetUber, setDeal, setPlan, type Shop } from "@/lib/api";
import { basisPoints, dealText, emailDeliveryWords, money, pence, planWords, statusTone, statusWords, when } from "@/lib/format";
import { ActionButton } from "@/components/action";
import { PageTitle, Pill, Problem } from "@/components/ui";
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
  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/shops" className="underline">
          ← Shops
        </Link>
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
                {shop.status !== "closed" ? (
                  <ActionButton
                    label="Open as owner"
                    variant="ink"
                    title={`Open ${shop.name} as its owner?`}
                    body={
                      <>
                        <p>Opens this shop&apos;s dashboard in a new tab as a support session. You can change what the owner can, for 30 minutes, and a band at the top says it is Dan support.</p>
                        <p className="mt-2">
                          Not in a support session: accepting the terms or deal, connecting Stripe, and cancelling an order paid by card. Those are the owner&apos;s own.
                        </p>
                        <p className="mt-2">It is recorded here, and everything you change shows in the shop&apos;s own Activity as Dan support, with your email on the line that opens the session.</p>
                      </>
                    }
                    confirm="Make the session"
                    run={async () => {
                      const made = await openSupport(admin.token, shop.id);
                      return {
                        label: "Support session ready",
                        value: made.link,
                        note: `Open it within ${made.linkMinutes} minutes; it works once. The session then lasts ${made.sessionMinutes} minutes, in that tab only. End it there when you are done.`,
                        open: "Open the dashboard",
                      };
                    }}
                    testId="open-support"
                  />
                ) : null}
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
              </div>
            </Section>

            <CardsSection shop={shop} token={admin.token} reload={reload} />
            <UsageSection shop={shop} />

            <Section title="Recent orders" testId="recent-orders">
              {data.recentOrders.length === 0 ? (
                <p className="text-sm text-ink-soft">No orders yet.</p>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="text-xs text-ink-soft uppercase">
                    <tr>
                      <th className="py-1">#</th>
                      <th>When</th>
                      <th>Status</th>
                      <th>How</th>
                      <th className="text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule">
                    {data.recentOrders.map((order) => (
                      <tr key={`${order.number}-${order.createdAt}`}>
                        <td className="py-1 font-display">{order.number}</td>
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
        <Row label="Terms accepted">{cards.termsAccepted ?? "-"}</Row>
        <Row label="Deal accepted">{dealText(cards.acceptedDeal)}</Row>
        <Row label="Own deal">{cards.ownDeal ? dealText(cards.ownDeal) : "None: the standard deal from Stripe"}</Row>
        <Row label="Uber Direct">
          <span data-testid="uber-state">{shop.uberConnected ? "Connected" : "Not connected"}</span>
        </Row>
      </dl>
      {stripeReset || uberReset ? (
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
