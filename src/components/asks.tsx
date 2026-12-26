import Link from "next/link";
import type { Action, Done } from "@/lib/action";
import { providerName } from "@/lib/ai/providers";
import {
  AdminError,
  approveDomain,
  clearRemovedDomain,
  closeShop,
  invite,
  makeAiKey,
  MCP_URL,
  openSupport,
  publishTerms,
  refuseDomain,
  remakeBuiltInDemos,
  removeDemoShop,
  removeFromWaitlist,
  removeProviderKey,
  removeShop,
  reopenShop,
  resetLink,
  resetSquare,
  resetStripe,
  resetUber,
  revokeAiKey,
  setDefaultProviderKey,
  setDemoSubdomain,
  setPlan,
  signOutEverywhere,
  withdrawTerms,
  type AiKey,
  type DemoShop,
  type DomainRequest,
  type LinkResult,
  type OneShop,
  type ProviderKey,
  type Shop,
  type WaitingEntry,
} from "@/lib/api";
import { STEP_MS } from "@/lib/back-step";
import { domainFoundWords, emailDeliveryWords, listed, neededWords, openOrdersWords, refuseReason, removeConfirmed } from "@/lib/format";
import { neverConnected, staysFor, type DomainItem } from "@/lib/inbox";
import { readLeftToDo, saveLeftToDo } from "@/lib/left-to-do";
import { INVITE_DAYS } from "@/lib/person";
import { mainAddressOf, openOrdersOf, SHOPS } from "@/lib/questions";
import { inviteKey, resetKey, RESET_HOURS, sentLinks } from "@/lib/sent-links";
import { endSession, isSignedInWith } from "@/lib/session";
import { bare, BUILT_IN_DEMOS, ownMainAddress, shopPath } from "@/lib/shop";
import { Breaks } from "./breaks";
import { useAnswer } from "./use-answer";

/*
 * Every question the app asks before it does something, with its words, in one
 * place (DAN-227): `actions.ask(suspendShop(shop))`. So the same thing asks the
 * same way in the Inbox, on a page and from Search. Each says what will happen
 * and names what it is about; what stops or removes something is `danger`.
 */

/**
 * A one-time link that the cloud emails. Once it has, a line is enough: the link
 * can be copied where the person or the shop is open (sent-link.tsx), for as
 * many `hours` as it works. `token` is the sign-in it was made with: a link is
 * not kept for whoever signs in after that one has ended.
 */
export function linkMade(token: string, made: LinkResult, { key, hours, title, note }: { key: string; hours: number; title: string; note: string }): Done {
  const delivery = emailDeliveryWords(made.emailDelivery);
  if (delivery.code === "sent") {
    if (isSignedInWith(token)) sentLinks.keep(key, made.link, hours);
    return { say: `Emailed to ${made.email}.` };
  }
  // The one from before has stopped working.
  sentLinks.drop(key);
  return { show: { title, value: made.link, note, delivery } };
}

/* ---- The way in ---- */

const INVITE_NOTE = `It works once, for ${INVITE_DAYS} days, and is not shown again. Making another stops this one.`;

async function makeInvite(token: string, email: string): Promise<Done> {
  const made = await invite(token, email);
  return linkMade(token, made, { key: inviteKey(made.email), hours: INVITE_DAYS * 24, title: `Invite for ${made.email}`, note: INVITE_NOTE });
}

/** Over the limit of emails to one address the cloud makes no link, so nothing has stopped working (`rate_limited`). */
const LAST_WORKS = "No new link was made: the last one still works.";

const inviteRefused = (code: string, email: string) => (code === "rate_limited" ? LAST_WORKS : code === "email_has_shop" ? <TheirShop email={email} /> : null);

/** The way to the shop somebody has already: a reset link and Restore are on its page. */
function TheirShop({ email }: { email: string }) {
  const { data } = useAnswer(SHOPS);
  const shop = data?.find(({ ownerEmail }) => ownerEmail?.toLowerCase() === email.toLowerCase());
  return shop ? (
    <Link href={shopPath(shop)} className="text-link">
      Open {shop.name}
    </Link>
  ) : null;
}

/** For somebody who may not be on the list. Search fills the email in. */
export function inviteSomeone(email = ""): Action {
  return {
    id: "invite-new",
    title: "Invite someone",
    body: <p>Makes a link for them to make their shop with, whether or not they are on the list. It works once, for {INVITE_DAYS} days. An earlier link that they have not used stops working. The cloud emails it to them, or you get it here to send yourself.</p>,
    confirm: "Make the invite",
    field: {
      label: "Their email",
      kind: "email",
      start: email,
      placeholder: "owner@example.com",
      check: (typed) => (/^[^@\s]+@[^@\s]+$/.test(typed) ? null : "Give the whole email."),
      testId: "invite-email",
    },
    run: makeInvite,
    refused: inviteRefused,
  };
}

/** For somebody on the list: Dan's yes, or a new link for one that has ended or got lost. */
export function inviteFor(entry: Pick<WaitingEntry, "email" | "invitedAt">): Action {
  const again = entry.invitedAt !== null;
  return {
    id: "invite",
    title: again ? `Send ${entry.email} a new invite?` : `Invite ${entry.email}?`,
    body: (
      <>
        <p>
          {again
            ? `Makes a new link for them to make their shop with. It works once, for ${INVITE_DAYS} days from now. The earlier link stops working.`
            : `This is your yes: it makes a link for them to make their shop with. It works once, for ${INVITE_DAYS} days.`}
        </p>
        <p>The cloud emails it to them, or you get it here to send yourself.</p>
      </>
    ),
    confirm: again ? "Send again" : "Make the invite",
    run: (token) => makeInvite(token, entry.email),
    refused: (code) => inviteRefused(code, entry.email),
  };
}

export function takeOffTheList(entry: Pick<WaitingEntry, "email" | "invitedAt" | "shopId">, leadsTo?: string): Action {
  return {
    id: "take-off",
    title: `Take ${entry.email} off the list?`,
    body: (
      <>
        <p>Their entry goes, with everything they wrote.{entry.invitedAt && !entry.shopId ? " An invite they have not used stops working." : ""}{entry.shopId ? " The shop they made stays." : ""}</p>
        <p>They can send the form again at any time, and are then back on the list.</p>
      </>
    ),
    confirm: "Take off the list",
    danger: true,
    run: async (token) => {
      await removeFromWaitlist(token, entry.email);
      sentLinks.drop(inviteKey(entry.email));
      return { say: `${entry.email} is off the list.`, go: leadsTo };
    },
  };
}

/* ---- A shop ---- */

/** A one-time link that opens the shop's dashboard in a tab of its own, as a visit from Dan support (DAN-62). The cloud says if it refuses. */
export function openAsOwner(shop: Pick<Shop, "id" | "name">): Action {
  return {
    id: "open-support",
    title: `Open ${shop.name} as its owner?`,
    body: (
      <>
        <p>You can then change what its owner can, for 30 minutes. A band at the top of the dashboard says that it is Dan support.</p>
        <p>
          Only its owner can accept terms or a deal, choose or connect Stripe or Square, change the bank details, import a menu or publish a draft of one, use the assistant, change the password or the AI key, or cancel an order paid by card.
        </p>
        <p>The visit is in the activity log here, and what you change is in the shop&apos;s own Activity as Dan support, with your email.</p>
      </>
    ),
    confirm: "Make the session",
    run: async (token) => {
      const made = await openSupport(token, shop.id);
      return {
        show: {
          title: `${shop.name} is ready to open`,
          value: made.link,
          open: "Open the dashboard",
          note: `Opens once, within ${made.linkMinutes} minutes. The visit then lasts ${made.sessionMinutes} minutes, in that tab only. End it there when you are done.`,
        },
      };
    },
  };
}

/** For an owner who cannot sign in. Whoever has the link has the shop, so it goes to the owner's own email and Dan does not see it (DAN-294). */
export function resetLinkFor(shop: Pick<Shop, "id" | "name" | "ownerEmail">): Action {
  const again = sentLinks.of(resetKey(shop.id)) !== null;
  return {
    id: "reset-link",
    title: again ? `Another reset link for ${shop.name}?` : `A reset link for ${shop.name}?`,
    body: (
      <>
        <p>
          Emails <strong>{shop.ownerEmail}</strong> a link to choose a new password. It works once, for {RESET_HOURS} hours. {again ? "The link you made before stops working." : "Any reset link from before stops working."}
        </p>
        <p>Once it is used, every other device of the shop is signed out, the one at the counter too, and so is any AI app the owner connected.</p>
        <p>
          <strong>Whoever has the link can take over the shop</strong>, so it goes only to that mailbox and you do not see it. Ask the caller which email they sign in with, and do not read it out to them.
        </p>
      </>
    ),
    confirm: again ? "Send again" : "Email the link",
    run: async (token) => {
      const { link, ...made } = await resetLink(token, shop.id);
      const key = resetKey(shop.id);
      if (link !== null) {
        const note = `For ${made.email}. It works once, for ${RESET_HOURS} hours, and is not shown again.`;
        return linkMade(token, { ...made, link }, { key, hours: RESET_HOURS, title: `Reset link for ${shop.name}`, note });
      }
      const delivery = emailDeliveryWords(made.emailDelivery);
      if (delivery.code !== "sent") {
        sentLinks.drop(key);
        throw new AdminError("not_emailed", `${delivery.text} Nobody has this link, and any reset link from before has stopped working. Try again in a few minutes.`);
      }
      if (isSignedInWith(token)) sentLinks.keep(key, null, RESET_HOURS);
      return { say: `Emailed to ${made.email}.` };
    },
    refused: (code) => (code === "rate_limited" ? (again ? LAST_WORKS : "No new link was made.") : null),
  };
}

/**
 * The orders that are still open, said first (DAN-211, text 64): after this
 * nobody at the shop can see, finish, reject or refund them in Dan. They are
 * asked for as the question opens. A cloud that does not say them leaves the
 * question as it was.
 */
function OpenOrders({ shop }: { shop: Pick<Shop, "id" | "cards"> }) {
  const { data } = useAnswer(openOrdersOf(shop.id));
  const words = data ? openOrdersWords(data, shop.cards.till) : null;
  return words ? (
    <p data-testid="open-orders">
      <strong>{words}</strong>
    </p>
  ) : null;
}

export function suspendShop(shop: Pick<Shop, "id" | "name" | "cards">): Action {
  return {
    id: "close-shop",
    title: `Suspend ${shop.name}?`,
    body: (
      <>
        <OpenOrders shop={shop} />
        <p>Customers can no longer order there, and its owner can no longer sign in, both at once. Everything in the shop stays, and you can restore it.</p>
        <p>This is yours alone. It is not the owner&apos;s own Open and Closed, and the owner cannot undo it.</p>
      </>
    ),
    confirm: "Suspend shop",
    danger: true,
    stopsShop: true,
    run: async (token) => {
      await closeShop(token, shop.id);
      return { say: `${shop.name} is suspended.` };
    },
  };
}

export function restoreShop(shop: Pick<Shop, "id" | "name">): Action {
  return {
    id: "reopen-shop",
    title: `Restore ${shop.name}?`,
    body: (
      <>
        <p>Its address and its owner&apos;s sign-in work again at once.</p>
        <p>To take orders, its owner then signs in and presses Open the shop. If the dashboard says Not open yet, it also says what is missing first.</p>
      </>
    ),
    confirm: "Restore shop",
    run: async (token) => {
      await reopenShop(token, shop.id);
      return { say: `${shop.name} is back. Its owner now signs in and presses Open the shop.` };
    },
  };
}

/** The addresses that work on Dan Pro only. A demo keeps all of its own on any plan. */
function proAddresses(shop: Pick<OneShop, "status" | "domains" | "subdomain" | "subdomainAddress">): string[] {
  if (shop.status === "demo") return [];
  return [...(shop.subdomain ? [bare(shop.subdomainAddress)] : []), ...shop.domains];
}

/**
 * For a move to Dan Basic: printed cards are not changed by it (DAN-258). The
 * address is asked for as the question opens. A cloud that does not say it
 * leaves the question as it was.
 */
function CardsStop({ shop }: { shop: Pick<OneShop, "id" | "status"> }) {
  // A demo keeps its own addresses on any plan: nothing is asked for it.
  const { data, problem, busy } = useAnswer(shop.status === "demo" ? null : mainAddressOf(shop.id));
  const address = ownMainAddress(data, shop);
  if (address) {
    return (
      <p data-testid="cards-stop">
        Cards printed with <Breaks text={address} /> stop working. Tell the owner to print new ones.
      </p>
    );
  }
  // Nothing to read: it only says that the cloud has answered, for a test that waits to see no sentence.
  return !busy && (data !== undefined || problem !== null) ? <span hidden data-testid="cards-asked" /> : null;
}

export function changePlan(shop: Pick<OneShop, "id" | "name" | "plan" | "status" | "domains" | "subdomain" | "subdomainAddress">): Action {
  const toBasic = shop.plan === "PRO";
  const plan = toBasic ? "Dan Basic" : "Dan Pro";
  // At a suspended shop none of them works on any plan.
  const addresses = shop.status === "closed" ? [] : proAddresses(shop);
  return {
    id: "change-plan",
    title: `Move ${shop.name} to ${plan}?`,
    body: (
      <>
        <p>
          {toBasic
            ? "Its Pro features lock again at once. Nothing is charged or refunded: Pro has no price yet."
            : "Every Pro feature unlocks for it at once. Nothing is charged: Pro has no price yet, and its features say Coming soon until each is built."}
        </p>
        {/* What the move changes for the shop's customers: the owner hears it from Dan first (DAN-211, text 47). */}
        {toBasic ? (
          <p data-testid="plan-customers">
            Every dish is served all day, and counted dishes sell without a limit. The shop&apos;s own address, online bookings, promo codes, menu languages and calls from tables stop for customers. Tell the owner first.
          </p>
        ) : null}
        {addresses.length > 0 ? (
          <p>
            {toBasic ? (
              <>
                <strong>{listed(addresses)} {addresses.length === 1 ? "stops" : "stop"} working at once</strong>, and {addresses.length === 1 ? "comes" : "come"} back if it is on Dan Pro again. Its order.dan.partners address goes on working.
              </>
            ) : (
              <>
                {listed(addresses)} {addresses.length === 1 ? "works" : "work"} again at once.
              </>
            )}
          </p>
        ) : null}
        {toBasic ? <CardsStop shop={shop} /> : null}
      </>
    ),
    confirm: `Move to ${plan}`,
    stopsShop: toBasic && addresses.length > 0,
    run: async (token) => {
      await setPlan(token, shop.id, toBasic ? "BASIC" : "PRO");
      return { say: `${shop.name} is on ${plan} now.` };
    },
  };
}

/**
 * A real or a test shop, once Dan has typed its address name (DAN-160). What is
 * left to do by hand is then kept over the list of shops. `requests`: the own
 * domains on their way in or out, which go from the Inbox with the shop.
 */
export function removeForGood(shop: Pick<Shop, "id" | "name" | "addressName" | "test" | "domains" | "cards">, requests: DomainRequest[]): Action {
  const address = shop.addressName ?? shop.id;
  // One that its owner removed is still in Vercel, and one that is ready may be.
  const own = (status: DomainRequest["status"]) => requests.filter((one) => one.shop === shop.id && one.status === status).map((one) => one.domain);
  const there = [...new Set([...shop.domains, ...own("removed")])];
  const maybe = own("ready").filter((domain) => !there.includes(domain));
  return {
    id: "remove-shop",
    title: `Remove ${shop.name} for good?`,
    body: (
      <>
        {/* It deletes them. */}
        <OpenOrders shop={shop} />
        <p>
          <strong>This cannot be undone.</strong> The shop goes with everything in it: its menu, orders, settings and photos, its unused links and its AI sign-ins. Its owner can no longer sign in, and its address name is free again.
        </p>
        <p>The terms its owner accepted stay on record.</p>
        {/* So that Dan knows before typing the name (DAN-318). */}
        {shop.test ? null : <p>The cloud refuses this while the shop&apos;s records are needed: for 7 years after an order that was paid or accepted.</p>}
        {shop.cards.stripeConnected ? <p>Its Stripe account is not closed: that is done in Stripe.</p> : null}
        {there.length > 0 ? <p>Afterwards take {listed(there)} out of Vercel.</p> : null}
        {maybe.length > 0 ? <p>If you have added {listed(maybe)} in Vercel already, take {maybe.length === 1 ? "it" : "them"} out there too.</p> : null}
      </>
    ),
    confirm: "Remove for good",
    danger: true,
    stopsShop: true,
    field: {
      label: `Type ${address} to confirm`,
      mono: true,
      check: (typed) => (removeConfirmed(shop, typed) ? null : `That is not its address name. Type ${address}.`),
      testId: "remove-shop-typed",
    },
    run: async (token, typed) => {
      try {
        await removeShop(token, shop.id, typed);
      } catch (error) {
        // It was removed at an earlier yes whose answer never came: only now is it known, so what is left to do is kept now.
        if (!(error instanceof AdminError && error.code === "not_found")) throw error;
      }
      sentLinks.drop(resetKey(shop.id));
      if (shop.cards.stripeConnected || there.length + maybe.length > 0) {
        saveLeftToDo([...readLeftToDo(), { shop: shop.name, at: new Date().toISOString(), stripe: shop.cards.stripeConnected, domains: there, maybe }]);
      }
      return { say: `${shop.name} is removed for good.`, go: shop.test ? "/shops?show=test" : "/shops" };
    },
    refused: (code, _typed, reasons) => (code === "records_needed" ? neededWords(reasons) : null),
  };
}

export function resetStripeOf(shop: Pick<Shop, "id" | "name" | "cards">): Action {
  const inUse = shop.cards.till !== "square";
  return {
    id: "reset-stripe",
    title: `Reset Stripe for ${shop.name}?`,
    body: (
      <>
        <p>
          Dan forgets this shop&apos;s Stripe account.
          {inUse
            ? " Customers cannot pay by card there until its owner connects again, from the start, under Settings, Integrations."
            : " Its cards go through Square, so this stops no card payment."}
        </p>
        <p>
          Nothing is deleted at Stripe, and the terms and the deal the owner accepted stay accepted. If an order paid through Stripe is cancelled after this, Dan cannot refund it: the shop refunds it in Stripe.
        </p>
      </>
    ),
    confirm: "Reset Stripe",
    danger: true,
    stopsShop: inUse,
    run: async (token) => {
      await resetStripe(token, shop.id);
      return { say: `Stripe is reset for ${shop.name}.${inUse ? " Its owner connects again under Settings, Integrations." : ""}` };
    },
  };
}

export function resetSquareOf(shop: Pick<Shop, "id" | "name" | "cards">): Action {
  const inUse = shop.cards.till === "square";
  return {
    id: "reset-square",
    title: `Reset Square for ${shop.name}?`,
    body: (
      <>
        <p>Dan&apos;s access to this shop&apos;s Square account ends and is forgotten.{inUse ? " Customers cannot pay by card there until its owner connects again under Settings, Integrations." : " Its owner can connect again under Settings, Integrations."}</p>
        <p>Payments and orders that are on Square stay there. A refund that is still to be made on Square then has to be made in Square, by the shop.</p>
      </>
    ),
    confirm: "Reset Square",
    danger: true,
    stopsShop: inUse,
    run: async (token) => {
      await resetSquare(token, shop.id);
      return { say: `Square is reset for ${shop.name}. Its owner ${inUse ? "connects" : "can connect"} again under Settings, Integrations.` };
    },
  };
}

export function resetUberOf(shop: Pick<Shop, "id" | "name">): Action {
  return {
    id: "reset-uber",
    title: `Reset Uber Direct for ${shop.name}?`,
    body: <p>Dan forgets this shop&apos;s Uber Direct keys and switches courier delivery off, so customers are no longer offered it. It cannot be put back for now: the dashboard has no place for the keys.</p>,
    confirm: "Reset Uber Direct",
    danger: true,
    stopsShop: true,
    run: async (token) => {
      await resetUber(token, shop.id);
      return { say: `Uber Direct is reset for ${shop.name}.` };
    },
  };
}

/* ---- Demo shops ---- */

const isBuiltIn = (demo: Pick<DemoShop, "addressName">) => BUILT_IN_DEMOS.some((built) => built.addressName === demo.addressName);

/** `leadsTo` is for the demo's own page, which is then gone. */
export function removeDemo(demo: Pick<DemoShop, "id" | "name" | "addressName">, leadsTo?: string): Action {
  return {
    id: "remove-demo",
    title: `Remove ${demo.name}?`,
    body: (
      <>
        <p>
          <strong>This cannot be undone.</strong> The demo goes with its orders, menu, settings and photos, and its address stops working at once.
        </p>
        {isBuiltIn(demo) ? <p>It is a built-in demo: you can make it again, as it first was, from the list of demos. The cloud also makes it again the next time it starts.</p> : null}
      </>
    ),
    confirm: "Remove this demo",
    danger: true,
    run: async (token) => {
      await removeDemoShop(token, demo.id);
      return { say: `${demo.name} is removed.`, go: leadsTo };
    },
  };
}

/** A demo's own <address>.dan.partners (DAN-121): it keeps it on any plan, and only Dan switches it. */
export function switchOwnAddress(demo: Pick<DemoShop, "id" | "name" | "subdomain" | "subdomainAddress">): Action {
  const host = bare(demo.subdomainAddress);
  const off = demo.subdomain;
  return {
    id: "demo-own-address",
    title: off ? `Switch off ${host}?` : `Switch on ${host}?`,
    body: off ? (
      <p>It stops working at once. The demo&apos;s order.dan.partners address goes on working. If {host} was its main address, its links and QR codes go back to order.dan.partners.</p>
    ) : (
      <p>
        Anyone can then order from {demo.name} at {host} as well, once that address leads to the ordering site in Cloudflare and in Vercel. Its links and QR codes keep its main address.
      </p>
    ),
    confirm: off ? "Switch it off" : "Switch it on",
    danger: off,
    run: async (token) => {
      await setDemoSubdomain(token, demo.id, !off);
      return { say: `${host} is ${off ? "off" : "on"}.` };
    },
  };
}

export function remakeDemos(missing: typeof BUILT_IN_DEMOS): Action {
  const names = listed(missing.map((demo) => demo.name));
  return {
    id: "remake-demos",
    title: "Make the built-in demos again?",
    body: <p>Makes {names} again, as {missing.length === 1 ? "it" : "they"} first came, with no orders. The demos that are there stay as they are.</p>,
    confirm: "Make them again",
    run: async (token) => {
      const made = await remakeBuiltInDemos(token);
      return { say: made.length > 0 ? `${listed(made.map((demo) => demo.name))} ${made.length === 1 ? "is" : "are"} back.` : "No built-in demo was missing any more." };
    },
  };
}

/* ---- Own domains ---- */

/** What to do in Vercel before a domain is connected. In the question, and beside the domain. */
export function VercelSteps() {
  return (
    <ol className="list-decimal space-y-1 pl-5" data-testid="vercel-steps">
      <li>In Vercel, open the ordering site&apos;s project (the one with order.dan.partners), then Settings, Domains.</li>
      <li>Add the domain, for Production, with no redirect.</li>
      <li>Wait until Vercel shows it as Valid Configuration.</li>
    </ol>
  );
}

export function connectDomain(request: Pick<DomainRequest, "shop" | "shopName" | "domain" | "status" | "found" | "foundValue" | "checkedAt">): Action {
  const found = domainFoundWords(request);
  return {
    id: "connect-domain",
    title: `Connect ${request.domain}?`,
    body: (
      <>
        {request.status === "waiting" ? (
          <p className="notice-warn" data-testid="connect-waiting">
            The cloud has not seen the record point at Dan yet.{found ? ` Its last check: ${found}` : ""} Connect only if Vercel already shows the domain as valid.
          </p>
        ) : null}
        <p>
          Customers then find {request.shopName} at {request.domain} at once, and its owner can make it the main address. It has to be in Vercel first:
        </p>
        <VercelSteps />
      </>
    ),
    confirm: "Connect it",
    run: async (token) => {
      await approveDomain(token, request.shop, request.domain);
      return { say: `${request.domain} is connected.` };
    },
  };
}

/** With a reason the owner reads in Settings, Domain. */
export function refuseTheDomain(request: Pick<DomainRequest, "shop" | "domain">): Action {
  return {
    id: "refuse-domain",
    title: `Refuse ${request.domain}?`,
    body: <p>The owner reads your reason in Settings, Domain, and can add the domain again once it is put right.</p>,
    confirm: "Refuse it",
    danger: true,
    field: {
      label: "Reason",
      hint: "Up to 300 characters, in words the owner understands.",
      kind: "text",
      maxLength: 300,
      placeholder: "This domain belongs to another business.",
      check: (typed) => (refuseReason(typed) ? null : "Give a reason the owner can read."),
      keep: `refuse ${request.shop} ${request.domain}`,
      testId: "refuse-reason",
    },
    run: async (token, typed) => {
      await refuseDomain(token, request.shop, request.domain, typed);
      return { say: `${request.domain} is refused. The owner sees why.` };
    },
  };
}

/** A removed one leaves the list. It may have to stay in Vercel. */
export function doneInVercel(item: DomainItem): Action {
  const { request } = item;
  const why = staysFor(item);
  return {
    id: "clear-domain",
    title: why ? `Clear the removed ${request.domain}?` : `Is ${request.domain} out of Vercel?`,
    body: why ? (
      <p>
        {why}, so leave it in Vercel. Only the one that {request.shopName} removed leaves this list.
      </p>
    ) : neverConnected(request) ? (
      <p>
        {request.shopName}&apos;s owner removed it before it was connected. If you had added it to the ordering site&apos;s project in Vercel (Settings, Domains), take it out there first. It then leaves this list.
      </p>
    ) : (
      <p>
        {request.shopName}&apos;s owner removed it, and it stopped working in Dan at once. Take it out of the ordering site&apos;s project in Vercel (Settings, Domains) first. It then leaves this list.
      </p>
    ),
    confirm: why ? "Clear it" : "It is out of Vercel",
    run: async (token) => {
      await clearRemovedDomain(token, request.shop, request.domain);
      return { say: `${request.domain} is done.` };
    },
  };
}

/* ---- Terms, AI keys, and Dan's own sign-in ---- */

/** `who`: whose dashboard then waits for a yes, as `askedWords` says it. `done` closes the form that the text was written in. */
export function publishTheTerms({ version, text }: { version: string; text: string }, who: string | null, done: () => void): Action {
  return {
    id: "publish-terms",
    title: `Publish terms ${version}?`,
    body: (
      <>
        <p>Anyone who joins from now on accepts them as they join.</p>
        <p>
          <strong>{who ?? "The owner of every shop"} cannot carry on in the dashboard until they accept them.</strong> It asks the next time they open it, and shows nothing else until then. Orders and card payments go on meanwhile.
        </p>
        <p>A version published by mistake can be withdrawn.</p>
      </>
    ),
    confirm: `Publish ${version}`,
    stopsShop: true,
    run: async (token) => {
      await publishTerms(token, version, text);
      done();
      return { say: `Terms ${version} are in force.` };
    },
  };
}

export function withdrawTheTerms(version: string): Action {
  return {
    id: "withdraw-terms",
    title: `Withdraw terms ${version}?`,
    body: (
      <p>
        Owners are no longer asked to accept this version. The latest earlier one, if there is one, is in force again. With none left, nobody is asked anything until you publish. What owners already accepted stays on record.
      </p>
    ),
    confirm: `Withdraw ${version}`,
    danger: true,
    run: async (token) => {
      await withdrawTerms(token, version);
      return { say: `Terms ${version} are withdrawn.` };
    },
  };
}

export function newAiKey(): Action {
  return {
    id: "make-ai-key",
    title: "New AI key",
    body: (
      <p>An AI assistant with this key can do the jobs named on this page, until you revoke it. You see the key once: copy it straight into the assistant&apos;s settings, and never into a chat, a document or a repository.</p>
    ),
    confirm: "Make the key",
    field: {
      label: "Name",
      hint: "Name it after where it will be used, so that you know which one to revoke.",
      placeholder: "Claude Code, cloud sessions",
      maxLength: 60,
      check: (typed) => (typed ? null : "Give it a name."),
      testId: "ai-key-name",
    },
    run: async (token, typed) => {
      const made = await makeAiKey(token, typed);
      return { show: { title: "Your new AI key", value: made.key, note: `Copy it now: it is not shown again. Give it to the assistant as the X-Dan-Admin-Key header for ${MCP_URL}.` } };
    },
  };
}

export function revokeKey(key: Pick<AiKey, "id" | "name">): Action {
  return {
    id: "revoke-ai-key",
    title: `Revoke ${key.name}?`,
    body: <p>The assistant that uses it is refused from its next request on. A revoked key cannot be turned on again: make a new one instead.</p>,
    confirm: "Revoke this key",
    danger: true,
    run: async (token) => {
      await revokeAiKey(token, key.id);
      return { say: `${key.name} is revoked.` };
    },
  };
}

export function startWithKey({ id, label }: Pick<ProviderKey, "id" | "label">): Action {
  return {
    id: "default-provider-key",
    title: `Start with ${label}?`,
    body: <p>Ask AI then starts with it, for every admin. In a chat you can still pick another key.</p>,
    confirm: "Make it the default",
    run: async (token) => {
      await setDefaultProviderKey(token, id);
      return { say: `Ask AI starts with ${label}.` };
    },
  };
}

export function deleteProviderKey({ id, label, provider }: Pick<ProviderKey, "id" | "label" | "provider">): Action {
  return {
    id: "delete-provider-key",
    title: `Delete ${label}?`,
    body: (
      <>
        <p>Ask AI can no longer use it, for any admin.</p>
        <p>
          <strong>{providerName(provider)} still takes this key.</strong> To end it for good, delete it there too.
        </p>
      </>
    ),
    confirm: "Delete this key",
    danger: true,
    run: async (token) => {
      await removeProviderKey(token, id);
      return { say: `${label} is deleted.` };
    },
  };
}

/** A newer version of this app is live. It asks first, because the page loads again. */
export function updateApp(): Action {
  return {
    id: "update-app",
    title: "Update Dan admin?",
    body: <p>A new version is ready. The page loads again, so save what you are typing first.</p>,
    confirm: "Update",
    run: async () => {
      // Closing the question takes a step back in the browser's history first.
      window.setTimeout(() => window.location.reload(), STEP_MS);
      return {};
    },
  };
}

/** For a lost laptop or phone. It ends the sign-in here too, so the sign-in page comes next. */
export function signOutEverywhereOf(email: string): Action {
  return {
    id: "sign-out-everywhere",
    title: "Sign out everywhere?",
    body: (
      <>
        <p>
          Every admin sign-in of <strong>{email}</strong> ends: in this browser, in other browsers and on other devices. You then sign in here again with Google.
        </p>
        <p>
          <strong>When a laptop or a phone is lost, first take it out of your Google account</strong> (myaccount.google.com, Security, Your devices): while it is signed in there, it can sign in here again.
        </p>
        <p>AI keys go on working. Revoke those that were on it, on the AI keys page.</p>
      </>
    ),
    confirm: "Sign out everywhere",
    danger: true,
    run: async (token) => {
      await signOutEverywhere(token);
      endSession("chosen", token);
      return {};
    },
  };
}
