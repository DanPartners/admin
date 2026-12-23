"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { AdminError, getMe, signOut, signOutEverywhere } from "@/lib/api";
import { saveSession, useSession } from "@/lib/session";
import { ActionDialog } from "./action";
import { CloseIcon, MenuIcon, PersonIcon } from "./icons";
import { DanMark } from "./mark";
import { SignIn } from "./sign-in";
import { buttonClass, MENU_ROW, useReveal } from "./ui";

const NAV = [
  { href: "/", label: "Overview" },
  { href: "/shops", label: "Shops" },
  { href: "/demos", label: "Demo shops" },
  { href: "/domains", label: "Own domains" },
  { href: "/waitlist", label: "Waiting list" },
  { href: "/terms", label: "Terms" },
  { href: "/activity", label: "Activity" },
  { href: "/ai-keys", label: "AI keys" },
];

type Admin = {
  token: string;
  email: string;
  /** Turns an error into words; a sign-in that ended signs out. */
  explain: (error: unknown) => string;
};

const AdminContext = createContext<Admin | null>(null);

export function useAdmin(): Admin {
  const admin = useContext(AdminContext);
  if (!admin) throw new Error("useAdmin outside the admin shell");
  return admin;
}

/** Every page: signed in, or the sign-in screen. */
export function Shell({ children }: { children: React.ReactNode }) {
  const session = useSession();
  const explain = useCallback((error: unknown) => {
    if (error instanceof AdminError) {
      if (error.code === "unauthorized") saveSession(null);
      return error.message;
    }
    return "Something went wrong. Try again.";
  }, []);
  // Each visit renews the sign-in in the cloud (30 days from now); keep this browser's copy of its end current.
  const token = session?.token;
  useEffect(() => {
    if (!token) return;
    let live = true;
    getMe(token)
      .then((me) => {
        if (live && me.endsAt) saveSession({ token, email: me.email, endsAt: me.endsAt });
      })
      .catch((error: unknown) => {
        if (live) explain(error);
      });
    return () => {
      live = false;
    };
  }, [token, explain]);
  if (!session) return <SignIn />;
  return (
    <AdminContext.Provider value={{ token: session.token, email: session.email, explain }}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-paper-raised focus:px-4 focus:py-2.5 focus:font-medium focus:shadow-float">
        Skip to the page
      </a>
      <Header token={session.token} email={session.email} />
      <main id="main" className="mx-auto max-w-6xl px-4 pt-6 pb-16 md:px-6 md:pt-8">
        {children}
      </main>
    </AdminContext.Provider>
  );
}

/**
 * One row at every width (DAN-226): the pages side by side where they fit and
 * the account behind a round button; under that, both behind one Menu button.
 */
function Header({ token, email }: { token: string; email: string }) {
  const path = usePathname();
  const account = useReveal();
  const menu = useReveal();
  const [endingAll, setEndingAll] = useState(false);
  const here = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  const you = (choose: (then?: () => void) => void) => (
    <>
      <p className="px-3 pt-2 pb-2 type-hint text-ink-soft">
        Signed in as
        <span className="block text-base font-medium wrap-anywhere text-ink" data-testid="signed-in-as">
          {email}
        </span>
      </p>
      <button
        type="button"
        className={MENU_ROW}
        onClick={() => {
          void signOut(token);
          saveSession(null);
        }}
      >
        Sign out
      </button>
      <button type="button" className={MENU_ROW} onClick={() => choose(() => setEndingAll(true))} data-testid="sign-out-everywhere">
        Sign out everywhere
      </button>
    </>
  );
  return (
    <header className="relative z-20 bg-chrome">
      <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-2 md:px-6">
        <Link href="/" className="flex min-h-control shrink-0 items-center gap-2.5 rounded-control">
          <DanMark size={32} />
          <span className="font-wordmark text-[1.75rem] leading-none">Dan</span>{" "}
          <span className="type-label text-ink-soft">
            Admin<span className="sr-only">, Overview</span>
          </span>
        </Link>

        <nav className="ml-1 hidden flex-1 items-center gap-0.5 lg:flex" aria-label="Admin">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={here(item.href) ? "page" : undefined}
              className={`flex min-h-control items-center rounded-row px-3 text-sm font-medium whitespace-nowrap transition-[background-color,color,box-shadow] duration-150 ${here(item.href) ? "bg-paper-raised text-ink shadow-knob" : "text-ink-soft hover:bg-tint-1 hover:text-ink"}`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="relative ml-auto hidden lg:block" {...account.box}>
          <button type="button" className={buttonClass("neutral", "icon")} aria-label={`Account, ${email}`} title={email} data-testid="account" {...account.button}>
            <PersonIcon />
          </button>
          {account.open ? (
            <div id={account.panelId} className="absolute top-full right-0 mt-1.5 w-72 rounded-panel bg-paper-raised p-1.5 shadow-float">
              {you(account.choose)}
            </div>
          ) : null}
        </div>

        <div className="ml-auto lg:hidden" {...menu.box}>
          <button type="button" className={buttonClass("neutral", "sm")} data-testid="menu" {...menu.button}>
            {menu.open ? <CloseIcon /> : <MenuIcon />}
            Menu
          </button>
          {menu.open ? (
            <div id={menu.panelId} className="absolute top-full right-3 left-3 mt-1.5 max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-panel bg-paper-raised p-1.5 shadow-float sm:left-auto sm:w-80">
              <nav aria-label="Admin">
                {NAV.map((item) => (
                  <Link key={item.href} href={item.href} aria-current={here(item.href) ? "page" : undefined} className={`${MENU_ROW} ${here(item.href) ? "bg-tint-2" : ""}`} onClick={() => menu.choose()}>
                    {item.label}
                  </Link>
                ))}
              </nav>
              <div className="mt-1.5 border-t border-rule pt-1.5">{you(menu.choose)}</div>
            </div>
          ) : null}
        </div>
      </div>
      <ActionDialog
        open={endingAll}
        onClose={() => setEndingAll(false)}
        title="Sign out everywhere?"
        body={
          <>
            <p>
              Every admin sign-in for <strong>{email}</strong> ends: in this browser, in other browsers, and on other devices. Use it if a laptop or phone is lost.
            </p>
            <p>You then sign in again here with Google. It is recorded in the activity log.</p>
          </>
        }
        confirm="Sign out everywhere"
        danger
        run={async () => {
          await signOutEverywhere(token);
          saveSession(null);
        }}
        testId="sign-out-everywhere"
      />
    </header>
  );
}
