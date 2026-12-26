"use client";

import { ArrowLeftRight, Copy, Download, ExternalLink, FileSpreadsheet, Link2, OctagonPause, Percent, Trash2 } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { questionsFor } from "@/lib/ai/questions";
import type { NamedSubject } from "@/lib/ai/subject";
import { FRESH_MS, type Answers, type Question } from "@/lib/answers";
import { AdminError, type DomainRequest, type OneShop, type Shop, type ShopNow } from "@/lib/api";
import { backStep } from "@/lib/back-step";
import { canOrder, type CanOrder, type Part } from "@/lib/can-order";
import { copyAndSay } from "@/lib/copy";
import { planWords } from "@/lib/format";
import { keepFocus } from "@/lib/keep-focus";
import { listMemory } from "@/lib/list-memory";
import { ACTIVITY, businessOf, DEMOS, DOMAINS, nowOf, SHOPS, shopOf, TERMS, usageOf, WAITLIST } from "@/lib/questions";
import { demoHit, shopHit } from "@/lib/search";
import { resetKey } from "@/lib/sent-links";
import { askNow, bare, kindOf, orderingPage, visitorDashboard } from "@/lib/shop";
import type { PeriodKey } from "@/lib/usage";
import type { MenuAction } from "./action-menu";
import { useAdmin } from "./admin-context";
import { useAskAbout, useAskAi } from "./ask-ai";
import { askActions } from "./ask-ai-question";
import { changePlan, openAsOwner, removeDemo, removeForGood, resetLinkFor, restoreShop, suspendShop, switchOwnAddress } from "./asks";
import { Breaks } from "./breaks";
import { Bones, Card } from "./card";
import { Head } from "./head";
import { LoadError } from "./load-error";
import { MenuDraft } from "./menu-draft";
import { MoreMenu } from "./more-menu";
import { OrdersFile } from "./orders-file";
import { OwnDeal } from "./own-deal";
import { useOpened } from "./quick-search";
import { SentLinkLine } from "./sent-link";
import { ShopAbout, WithCopy } from "./shop-about";
import { ShopAnswer } from "./shop-answer";
import { ShopBusiness } from "./shop-business";
import { ShopCards } from "./shop-cards";
import { ShopFacts, type ShopPlace } from "./shop-facts";
import { ShopHistory } from "./shop-history";
import { ShopOrders } from "./shop-orders";
import { ShopSaid } from "./shop-said";
import { ShopSales } from "./shop-sales";
import { Tabs } from "./tabs";
import { Button, Pill } from "./ui";
import { useAnswer, useEvery } from "./use-answer";
import { useIsCut } from "./use-is-cut";
import { useNow } from "./use-now";
import { useTitle } from "./use-title";

/** While an owner is on the phone, what the page says about their shop is never further behind than this. */
const FACTS_MS = 30_000;

const TABS = [
  { value: "orders", label: "Orders" },
  { value: "sales", label: "Sales" },
  { value: "history", label: "History" },
] as const;
type ShopTab = (typeof TABS)[number]["value"];

/** A form at the side: its own deal, a menu draft, or its orders as a file. */
type Sheet = "deal" | "menu" | "orders";

/** What a list or Search knew of the shop already: enough for the top of its page. */
type KnownShop = Pick<Shop, "id" | "name" | "addressName" | "status" | "test" | "ownerEmail">;

/**
 * One shop. It is open while its owner is on the phone, so the answer to why
 * customers cannot order is on the first screen, and each part is asked for and
 * can fail by itself.
 */
export function ShopView({ shopId }: { shopId: string }) {
  const { answers, actions } = useAdmin();
  const clock = useNow();
  const shop = useAnswer(shopOf(shopId));
  const [nowQuestion] = useState(() => nowAsked(answers, shopId));
  const asked = useAnswer(shop.data && askNow(shop.data) ? nowQuestion : null);
  const usage = useAnswer(usageOf(shopId));
  const business = useAnswer(shop.data && shop.data.status !== "demo" ? businessOf(shopId) : null);
  const terms = useAnswer(TERMS);
  const domains = useAnswer(DOMAINS);
  const activity = useAnswer(ACTIVITY);
  const waitlist = useAnswer(WAITLIST);
  const isGone = shop.code === "not_found";
  useEvery(
    FACTS_MS,
    () => {
      shop.reload();
      asked.reload();
    },
    !isGone,
  );

  const known = isGone ? null : (shop.data ?? knownFromLists(answers, shopId));
  const title = useIsCut<HTMLHeadingElement>(known?.name ?? "");
  useTitle(known?.name);
  useOpened(shop.data && !isGone ? (shop.data.status === "demo" ? demoHit(shop.data) : shopHit(shop.data)) : null);
  const askAi = useAskAi();
  const subject: NamedSubject | null = shop.data && !isGone ? { kind: "shop", id: shop.data.id, name: shop.data.name, isDemo: shop.data.status === "demo" } : null;
  useAskAbout(subject);
  const [check, ...otherQuestions] = subject ? questionsFor(subject) : [];

  const { tab, openTab } = useShopTab();
  const [period, setPeriod] = useState<PeriodKey>("week");
  const [sheet, setSheet] = useState<{ open: Sheet | null; times: number }>({ open: null, times: 0 });
  const openSheet = (open: Sheet) => setSheet(({ times }) => ({ open, times: times + 1 }));
  const closeSheet = () => setSheet((now) => ({ ...now, open: null }));

  const answerCard = useRef<HTMLElement>(null);
  const work = useRef<HTMLDivElement>(null);
  const cardsCard = useRef<HTMLElement>(null);
  const aboutCard = useRef<HTMLElement>(null);

  /** A fact leads to where the page says more about it. */
  function go(place: ShopPlace) {
    if (place === "orders" || place === "sales") openTab(place);
    if (place === "sales") setPeriod("today");
    const part = { answer: answerCard, orders: work, sales: work, cards: cardsCard, about: aboutCard }[place].current;
    if (!part) return;
    leadTo(part);
    part.scrollIntoView({ block: "nearest" });
  }

  if (!known) return <NoShop shopId={shopId} back={backTo(null, shopId)} isGone={isGone} problem={shop.problem} busy={shop.busy} onAgain={shop.reload} />;

  const now: Part<ShopNow> = { data: asked.data ?? undefined, problem: asked.problem };
  const page = orderingPage(known);
  const answer: CanOrder = shop.data
    ? canOrder(
        {
          shop: shop.data,
          now,
          signedIn: usage.data && usage.data.lastSignInAt !== null,
          lastOrderAt: usage.data?.lastOrderAt,
          terms,
          domains,
          activity: activity.data,
        },
        clock,
      )
    : { answer: "reading", tone: "none", words: "Reading the shop…", tell: null, lines: [] };
  const answerParts = [shop, asked, terms, domains, activity, usage];

  const doors = (narrow: string) => (
    <>
      <Button variant="accent" onClick={() => actions.ask(openAsOwner(known))} data-testid={`open-support${narrow}`}>
        <ExternalLink size={16} aria-hidden />
        Open as owner
      </Button>
      {known.ownerEmail && known.status === "open" ? (
        <Button onClick={() => actions.ask(resetLinkFor(known))} data-testid={`reset-link${narrow}`}>
          Reset link
        </Button>
      ) : null}
    </>
  );
  // The cloud refuses both for a suspended shop.
  const hasDoors = known.status !== "closed";

  return (
    <div className="stack" ref={keepFocus} tabIndex={-1}>
      <Head
        title={known.name}
        titleRef={title.ref}
        back={backTo(known, shopId)}
        actions={
          <>
            {hasDoors ? <div className="head-wide">{doors("")}</div> : null}
            {shop.data ? <MoreMenu label={`More for ${known.name}`} actions={moreFor(shop.data, domains.data ?? [], { actions, openSheet, questions: askActions(askAi, otherQuestions) })} /> : <span className="round invisible" aria-hidden />}
          </>
        }
      />
      {title.isCut ? (
        <p className="whole-title" aria-hidden>
          {known.name}
        </p>
      ) : null}
      <div className="top-facts">
        <Pill tone={known.status === "open" ? "ok" : known.status === "closed" ? "bad" : "none"} testId="shop-status">
          {known.status === "open" ? "Active" : known.status === "closed" ? "Suspended" : "Demo"}
        </Pill>
        {known.test ? <Pill testId="shop-test">Test</Pill> : null}
        {page ? (
          <a href={page} target="_blank" rel="noopener noreferrer" data-testid="ordering-page">
            <span>
              <Breaks text={bare(page)} />
              <span className="sr-only">, in a new tab</span>
            </span>
          </a>
        ) : null}
        {known.ownerEmail ? (
          <span className="top-email">
            <span>
              <WithCopy value={known.ownerEmail} what="the owner's email">
                <a href={mailTo(known.ownerEmail)}>
                  <Breaks text={known.ownerEmail} />
                </a>
              </WithCopy>
            </span>
          </span>
        ) : null}
      </div>
      {shop.problem ? (
        <LoadError busy={shop.busy} onRetry={shop.reload}>
          This shop could not be read{shop.data ? " again" : ""}. {shop.problem}
        </LoadError>
      ) : null}

      <Card testId="shop-facts">
        <ShopFacts shop={shop.data} now={now} usage={usage} clock={clock} onGo={go} />
        {usage.problem ? (
          <LoadError busy={usage.busy} onRetry={usage.reload}>
            Its orders and sign-ins could not be read{usage.data ? " again" : ""}. {usage.problem}
          </LoadError>
        ) : null}
        <SentLinkLine of={resetKey(known.id)} name="Reset link" />
      </Card>
      {hasDoors ? <div className="head-narrow">{doors("-narrow")}</div> : null}

      <div className="record">
        <div>
          <ShopAnswer
            ref={answerCard}
            answer={answer}
            page={page}
            question={check}
            onRestore={() => actions.ask(restoreShop(known))}
            at={hasDoors ? asked.readAt : shop.readAt}
            busy={answerParts.some((one) => one.busy)}
            onAgain={() => answerParts.forEach((one) => one.reload())}
          />
          <div ref={work} tabIndex={-1} className="record-work">
            <Tabs label="About this shop" value={tab} options={TABS} onChoose={openTab} className="record-tabs" testId="shop-tabs" />
            {tab === "orders" ? (
              <ShopOrders shopId={shopId} isDemo={known.status === "demo"} />
            ) : tab === "sales" ? (
              <ShopSales usage={usage} period={period} onPeriod={setPeriod} now={clock} isDemo={known.status === "demo"} />
            ) : (
              <ShopHistory shopId={known.id} activity={activity} />
            )}
          </div>
        </div>
        <div className="record-beside">
          {shop.data ? (
            <>
              {shop.data.status === "demo" ? null : <ShopCards ref={cardsCard} shop={shop.data} hasUber={now.data?.uberConnected ?? false} onOwnDeal={() => openSheet("deal")} />}
              <ShopAbout ref={aboutCard} shop={shop.data} usage={usage} activity={activity} domains={domains} />
              {shop.data.status === "demo" ? null : <ShopBusiness business={business} />}
              {shop.data.status === "demo" ? null : <ShopSaid shopId={shop.data.id} waitlist={waitlist} now={clock} />}
            </>
          ) : shop.problem ? null : (
            <Card title="Shop">
              <Bones rows={6} />
            </Card>
          )}
        </div>
      </div>

      {shop.data ? (
        <>
          {shop.data.status === "demo" ? null : (
            <>
              <OwnDeal key={`deal ${sheet.times}`} shop={shop.data} open={sheet.open === "deal"} onClose={closeSheet} />
              <OrdersFile key={`orders ${sheet.times}`} shop={shop.data} open={sheet.open === "orders"} onClose={closeSheet} />
            </>
          )}
          <MenuDraft key={`menu ${sheet.times}`} shop={shop.data} open={sheet.open === "menu"} onClose={closeSheet} />
        </>
      ) : null}
    </div>
  );
}

/** Gives a part of the page the focus, with a ring round it: a press on the words in it does that too, and needs none. */
function leadTo(part: HTMLElement) {
  part.dataset.led = "true";
  part.addEventListener("blur", () => delete part.dataset.led, { once: true });
  part.focus({ preventScroll: true });
}

/** Which tab is open is in the address, so that Back to this page and a link to it show the same one. Changing it is no step of its own. */
function useShopTab(): { tab: ShopTab; openTab: (tab: ShopTab) => void } {
  const pathname = usePathname();
  const asked = useSearchParams().get("tab");
  return {
    tab: TABS.find(({ value }) => value === asked)?.value ?? "orders",
    openTab: (tab) => backStep.show(tab === "orders" ? pathname : `${pathname}?tab=${tab}`, true),
  };
}

/**
 * What only the running shop can say. After every action all that is on the
 * screen is asked again at once, so also after Suspend: whether this shop may be
 * asked is therefore settled first, from its newest state. Null: it was not
 * asked, so what it said before the suspension is never shown after it.
 */
function nowAsked(answers: Answers, shopId: string): Question<ShopNow | null> {
  return {
    key: `asked-now/${shopId}`,
    ask: async (token) => {
      await answers.ask(shopOf(shopId), FRESH_MS);
      const { data, problem, code } = answers.read(shopOf(shopId));
      if (!data || problem) throw new AdminError(code ?? "unread", problem ?? "The shop could not be read.");
      return askNow(data) ? nowOf(shopId).ask(token) : null;
    },
  };
}

/** The shop as a list has it, so that its name and state are there at once. */
function knownFromLists(answers: Answers, shopId: string): KnownShop | null {
  const isIt = (one: Pick<Shop, "id" | "addressName">) => one.id === shopId || one.addressName === shopId;
  const demo = answers.read(DEMOS).data?.find(isIt);
  return answers.read(SHOPS).data?.find(isIt) ?? (demo ? { ...demo, status: "demo", test: false, ownerEmail: null } : null);
}

/** Back to the list it was opened from, as it was left. Without that, the tab it is on. */
function backTo(shop: KnownShop | null, shopId: string) {
  const opened = listMemory.openedIn("/shops");
  const isFromList = opened !== null && [shopId, shop?.id, shop?.addressName].includes(opened);
  const kind = shop && !isFromList ? kindOf(shop) : "real";
  return { href: kind === "real" ? "/shops" : `/shops?show=${kind}`, label: "Shops" };
}

const mailTo = (email: string) => `mailto:${encodeURIComponent(email).replace("%40", "@")}`;

type Ask = ReturnType<typeof useAdmin>["actions"];

type MoreNeeds = { actions: Ask; openSheet: (open: Sheet) => void; /** For Ask AI. */ questions: MenuAction[] };

/** What is not needed on every call, with what stops the shop or takes it away last. */
function moreFor(shop: OneShop, requests: DomainRequest[], { actions, openSheet, questions }: MoreNeeds): MenuAction[] {
  const isDemo = shop.status === "demo";
  const isSuspended = shop.status === "closed";
  const plan: MenuAction = {
    label: `Move to ${planWords(shop.plan === "PRO" ? "BASIC" : "PRO")}`,
    icon: ArrowLeftRight,
    onChoose: () => actions.ask(changePlan(shop)),
    testId: "change-plan",
  };
  const draft: MenuAction = { label: "Save a menu draft", icon: FileSpreadsheet, onChoose: () => openSheet("menu"), testId: "open-menu-draft" };
  if (isDemo) {
    return [
      plan,
      draft,
      {
        label: "Copy the dashboard link for a visitor",
        icon: Copy,
        onChoose: () => void copyAndSay(visitorDashboard(shop), "The link is copied. It opens the dashboard with no password."),
        testId: "copy-visitor",
      },
      { label: `Switch ${shop.subdomain ? "off" : "on"} its own address`, icon: Link2, onChoose: () => actions.ask(switchOwnAddress(shop)), testId: "demo-own-address" },
      ...questions,
      { label: "Remove this demo", icon: Trash2, onChoose: () => actions.ask(removeDemo(shop, "/shops?show=demo")), apart: true, danger: true, testId: "remove-demo" },
    ];
  }
  return [
    plan,
    { label: "Set its own deal", icon: Percent, onChoose: () => openSheet("deal"), testId: "set-deal" },
    // The cloud refuses a draft for a suspended shop.
    ...(isSuspended ? [] : [draft]),
    { label: "Download its orders", icon: Download, onChoose: () => openSheet("orders"), testId: "open-orders-file" },
    { label: "Copy the id", icon: Copy, onChoose: () => void copyAndSay(shop.id, "The id is copied."), testId: "copy-id" },
    ...questions,
    ...(isSuspended ? [] : [{ label: "Suspend shop", icon: OctagonPause, onChoose: () => actions.ask(suspendShop(shop)), apart: true, danger: true, testId: "close-shop" }]),
    { label: "Remove for good", icon: Trash2, onChoose: () => actions.ask(removeForGood(shop, requests)), apart: isSuspended, danger: true, testId: "remove-shop" },
  ];
}

/** Before its name is known, when it cannot be read, and when there is no such shop. */
function NoShop({
  shopId,
  back,
  isGone,
  problem,
  busy,
  onAgain,
}: {
  shopId: string;
  back: { href: string; label: string };
  isGone: boolean;
  problem: string | null;
  busy: boolean;
  onAgain: () => void;
}) {
  return (
    <div className="stack">
      <Head title={isGone ? "No such shop" : "Shop"} back={back} />
      {isGone ? (
        <Card testId="no-shop">
          <div className="card-body">
            <p>
              There is no shop at <strong className="wrap-anywhere">{shopId}</strong>. It was removed, or the address is not quite right.
            </p>
            <p>
              <Link className="inline-link" href="/shops">
                See all shops
              </Link>
            </p>
          </div>
        </Card>
      ) : problem ? (
        <LoadError busy={busy} onRetry={onAgain}>
          The shop could not be read. {problem}
        </LoadError>
      ) : (
        <Card>
          <Bones rows={6} />
        </Card>
      )}
    </div>
  );
}
