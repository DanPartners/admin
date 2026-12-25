"use client";

import { CircleArrowUp, Ellipsis, LogOut, PanelLeftClose, PanelLeftOpen, ShieldAlert, Smartphone } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState, type MouseEvent, type SyntheticEvent } from "react";
import { HAND_OVER_PATH, isApple, isInstalled, putOnThis } from "@/lib/hand-over";
import { badgeText, waitingNumber } from "@/lib/inbox";
import { initials } from "@/lib/initials";
import { DAILY, isOpenItem, MORE, type NavItem } from "@/lib/nav";
import { useNewVersion } from "@/lib/new-version";
import { DOMAINS, WAITLIST } from "@/lib/questions";
import { useAdmin } from "./admin-context";
import { AskAiButton } from "./ask-ai-button";
import { signOutEverywhereOf, updateApp } from "./asks";
import { Layer } from "./layer";
import { DanMark } from "./mark";
import { SearchButton } from "./quick-search";
import { useAnswer } from "./use-answer";

/** Which page is open, for a menu entry: the page itself, or one that belongs to it. */
function current(item: NavItem, pathname: string): "page" | "true" | undefined {
  if (pathname === item.href) return "page";
  return isOpenItem(item, pathname) ? "true" : undefined;
}

/**
 * How many things wait for Dan, as a number to see and as words to hear. There
 * is none until both lists have been read: half of it would be a wrong number.
 */
function Waiting({ item, className }: { item: NavItem; className: string }) {
  const waitlist = useAnswer(item.waiting ? WAITLIST : null);
  const domains = useAnswer(item.waiting ? DOMAINS : null);
  const waiting = waitingNumber({ waitlist: waitlist.data ?? null, domains: domains.data ?? null });
  if (!waiting) return null;
  return (
    <>
      <span className={className} data-testid="waiting-number" aria-hidden>
        {badgeText(waiting)}
      </span>
      <span className="sr-only">, {waiting} waiting</span>
    </>
  );
}

/** The seal alone, before it is known who is there. */
export function BareMenu() {
  return (
    <aside className="menu">
      <Brand />
    </aside>
  );
}

function Brand() {
  return (
    <Link href="/" className="menu-brand" aria-label="Dan admin, Home">
      <DanMark size={28} />
      <span className="menu-name">Dan</span> <span className="menu-tag">Admin</span>
    </Link>
  );
}

/**
 * The menu down the side: icons with their words where there is room, or icons.
 * It asks its own width which of the two it is (src/app/frame.css).
 */
export function SideMenu({ folded, onFold, inert }: { folded: boolean; onFold: () => void; /** Ask AI lies over it. */ inert: boolean }) {
  const [tip, setTip] = useState<{ text: string; top: number } | null>(null);

  // An icon alone says nothing, so its name shows beside it.
  function showTip({ target }: SyntheticEvent) {
    const row = target instanceof Element ? target.closest(".menu-row") : null;
    const label = row?.querySelector<HTMLElement>(".menu-label");
    const isHidden = label && label.offsetWidth <= 1;
    if (!row || !isHidden) return setTip(null);
    const { top, height } = row.getBoundingClientRect();
    setTip({ text: label.textContent ?? "", top: top + height / 2 });
  }

  return (
    <>
      <aside
        className="menu"
        inert={inert}
        onPointerOver={showTip}
        onPointerLeave={() => setTip(null)}
        onFocus={(event) => {
          if (event.target.matches(":focus-visible")) showTip(event);
        }}
        onBlur={() => setTip(null)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setTip(null);
        }}
      >
        <Brand />
        <SearchButton />
        <nav className="menu-group" aria-label="Main">
          {DAILY.map((item) => (
            <MenuLink key={item.href} item={item} />
          ))}
        </nav>
        <nav className="menu-group menu-second" aria-label="More">
          {MORE.map((item) => (
            <MenuLink key={item.href} item={item} />
          ))}
        </nav>
        <div className="menu-foot">
          <AskAiButton />
          <UpdateButton />
          <MoreButton />
          <button type="button" className="menu-row menu-fold" onClick={onFold}>
            {folded ? <PanelLeftOpen size={18} aria-hidden /> : <PanelLeftClose size={18} aria-hidden />}
            <span className="menu-label">{folded ? "Open the menu" : "Fold the menu"}</span>
          </button>
          <AccountButton />
        </div>
      </aside>
      {tip ? (
        <div className="menu-tip" style={{ top: tip.top }} aria-hidden>
          {tip.text}
        </div>
      ) : null}
    </>
  );
}

/** A press on the place that is open already goes to the top of the page and asks the cloud again. */
function usePressAgain(item: NavItem) {
  const pathname = usePathname();
  const { answers } = useAdmin();
  return (event: MouseEvent) => {
    if (pathname !== item.href || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    // With filters in the address the link still has somewhere to go: the page without them.
    if (window.location.search === "") event.preventDefault();
    window.scrollTo({ top: 0 });
    answers.refresh(0);
  };
}

function MenuLink({ item }: { item: NavItem }) {
  const pathname = usePathname();
  const onClick = usePressAgain(item);
  return (
    <Link href={item.href} className="menu-row" aria-current={current(item, pathname)} onClick={onClick}>
      <item.icon size={18} aria-hidden />
      <span className="menu-label">{item.label}</span>
      <Waiting item={item} className="menu-count" />
    </Link>
  );
}

function BarLink({ item }: { item: NavItem }) {
  const pathname = usePathname();
  const onClick = usePressAgain(item);
  return (
    <Link href={item.href} className="bar-item" aria-current={current(item, pathname)} onClick={onClick}>
      <item.icon size={22} aria-hidden />
      <span className="bar-label">{item.label}</span>
      <Waiting item={item} className="bar-count" />
    </Link>
  );
}

function AccountButton() {
  const { email } = useAdmin();
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        ref={button}
        type="button"
        className="menu-row menu-me"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        data-testid="account"
      >
        <span className="avatar" aria-hidden>
          {initials(email)}
        </span>
        <span className="sr-only">Your account, </span>
        <span className="menu-label">{email}</span>
      </button>
      <Layer open={open} onClose={() => setOpen(false)} kind="menu" label="Your account" from={button} testId="account-menu">
        <Account onDone={() => setOpen(false)} />
      </Layer>
    </>
  );
}

/*
 * A newer version of this app is live. It is offered in the menu, where it
 * covers no button of a page, and in what More opens where the menu has no
 * room for the row: More then has a dot (src/lib/new-version.ts).
 */
function UpdateButton() {
  const { actions } = useAdmin();
  if (!useNewVersion()) return null;
  return (
    <button type="button" className="menu-row menu-update" aria-haspopup="dialog" onClick={() => actions.ask(updateApp())} data-testid="update-app">
      <CircleArrowUp size={18} aria-hidden />
      <span className="menu-label">Update</span>
    </button>
  );
}

function UpdateRow({ onDone }: { onDone: () => void }) {
  const { actions } = useAdmin();
  if (!useNewVersion()) return null;
  return (
    <button
      type="button"
      className="layer-row is-update"
      onClick={() => {
        onDone();
        actions.ask(updateApp());
      }}
      data-testid="update-app"
    >
      <CircleArrowUp size={18} aria-hidden />
      <span className="layer-row-words">Update to the new version</span>
    </button>
  );
}

function UpdateDot() {
  if (!useNewVersion()) return null;
  return (
    <>
      <span className="update-dot" aria-hidden />
      <span className="sr-only">, a new version is ready</span>
    </>
  );
}

/** Where the menu has no room for its second group: under a finger, or on a short screen. */
function MoreButton() {
  const pathname = usePathname();
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        ref={button}
        type="button"
        className="menu-row menu-more"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-current={MORE.some((item) => isOpenItem(item, pathname)) ? "true" : undefined}
        onClick={() => setOpen(true)}
        data-testid="menu"
      >
        <Ellipsis size={18} aria-hidden />
        <span className="menu-label">More</span>
        <UpdateDot />
      </button>
      <Layer open={open} onClose={() => setOpen(false)} kind="menu" label="More pages and your account" from={button} testId="more-pages">
        <UpdateRow onDone={() => setOpen(false)} />
        <MorePages />
        <Account onDone={() => setOpen(false)} />
      </Layer>
    </>
  );
}

/** On a phone: the pages for every day under the thumb, and the rest behind More. */
export function BottomBar({ inert }: { inert: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <nav className="bar" aria-label="Main" inert={inert}>
      {DAILY.map((item) => (
        <BarLink key={item.href} item={item} />
      ))}
      <button
        type="button"
        className="bar-item"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-current={MORE.some((item) => isOpenItem(item, pathname)) ? "true" : undefined}
        onClick={() => setOpen(true)}
        data-testid="menu"
      >
        <Ellipsis size={22} aria-hidden />
        <span className="bar-label">More</span>
        <UpdateDot />
      </button>
      <Layer open={open} onClose={() => setOpen(false)} kind="menu" label="More pages and your account" testId="more-pages">
        <UpdateRow onDone={() => setOpen(false)} />
        <MorePages />
        <Account onDone={() => setOpen(false)} />
      </Layer>
    </nav>
  );
}

function MorePages() {
  const pathname = usePathname();
  return MORE.map((item) => (
    <Link key={item.href} href={item.href} className="layer-row" aria-current={current(item, pathname)}>
      <item.icon size={18} aria-hidden />
      <span className="layer-row-words">{item.label}</span>
    </Link>
  ));
}

function Account({ onDone }: { onDone: () => void }) {
  const { email, actions, signOut } = useAdmin();
  return (
    <div className="layer-group">
      <p className="layer-me">
        <span className="avatar" aria-hidden>
          {initials(email)}
        </span>
        <span data-testid="signed-in-as">{email}</span>
      </p>
      {isApple() && !isInstalled() ? (
        // Every other browser has a button of its own for it.
        <Link href={HAND_OVER_PATH} className="layer-row" data-testid="put-on-phone-link">
          <Smartphone size={18} aria-hidden />
          <span className="layer-row-words">{putOnThis()}</span>
        </Link>
      ) : null}
      <button type="button" className="layer-row" onClick={signOut} data-testid="sign-out">
        <LogOut size={18} aria-hidden />
        <span className="layer-row-words">Sign out</span>
      </button>
      <button
        type="button"
        className="layer-row is-danger"
        onClick={() => {
          onDone();
          actions.ask(signOutEverywhereOf(email));
        }}
        data-testid="sign-out-everywhere"
      >
        <ShieldAlert size={18} aria-hidden />
        <span className="layer-row-words">Sign out everywhere</span>
      </button>
    </div>
  );
}
