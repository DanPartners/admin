"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createActions } from "@/lib/action";
import { createAnswers, FRESH_MS, problemOf } from "@/lib/answers";
import { getMe, signOut, watchCalls, type Session } from "@/lib/api";
import { backStep } from "@/lib/back-step";
import { AGAIN_MS, createConnection, FINE } from "@/lib/connection";
import { readFolded, saveFolded } from "@/lib/folded-menu";
import { HAND_OVER_PATH, isApple, isInstalled } from "@/lib/hand-over";
import { watchKeyboard } from "@/lib/keyboard";
import { listMemory } from "@/lib/list-memory";
import { useNewVersion, watchVersion } from "@/lib/new-version";
import { notices } from "@/lib/notices";
import { sentLinks } from "@/lib/sent-links";
import { endSession, renewSession, signedOutHereOnly, useSession, whyOut } from "@/lib/session";
import { startWorker } from "@/lib/worker";
import { Questions } from "./action";
import { AdminContext, type Admin } from "./admin-context";
import { ConnectionLine } from "./connection-line";
import { Notices } from "./notices";
import { QuickSearchProvider } from "./quick-search";
import { BareMenu, BottomBar, SideMenu } from "./side-menu";
import { SignIn } from "./sign-in";

/** Away for longer than this, and what is on the screen is asked for again. */
const AWAY_MS = 60_000;

/** Every page: signed in, or the sign-in page. Until the browser has looked, neither: a sign-in page that flashes past says something that is not so. */
export function Shell({ children }: { children: ReactNode }) {
  const session = useSession();
  const pathname = usePathname();
  // Nobody has signed in yet in the app on an iPhone's home screen: a sign-in may have come along from Safari, in a cookie that only one page can read.
  const mustLook = session === null && pathname !== HAND_OVER_PATH && whyOut() === null && isApple() && isInstalled();
  useEffect(() => {
    // Not the router's way: a page's cookies go by the address it was loaded with.
    if (mustLook) window.location.replace(HAND_OVER_PATH);
  }, [mustLook]);
  useEffect(startWorker, []);
  useEffect(watchVersion, []);
  if (session === undefined || mustLook) return <BareShell />;
  if (!session) return <SignIn />;
  return (
    <SignedIn key={session.token} session={session}>
      {children}
    </SignedIn>
  );
}

/** What belongs to one sign-in: its answers, its question, and who is silent. */
function useAdminOf({ token, email }: Session): Admin {
  const router = useRouter();
  const [made] = useState(() => {
    const answers = createAnswers(token);
    /** Does it, and has everything on the screen read again, also when it failed: it may have been done all the same. */
    async function act<T>(run: (token: string) => Promise<T>): Promise<T> {
      try {
        return await run(token);
      } finally {
        answers.changed();
      }
    }
    return {
      answers,
      act,
      actions: createActions({
        act,
        say: notices.say,
        where: () => window.location.pathname,
        // In the place of the page whose shop or person is gone, so that Back does not lead there. On a phone the question
        // holds a step of the browser's history, and the new page takes that one.
        go: (path) => {
          backStep.follow();
          router.replace(path);
        },
      }),
      connection: createConnection({
        // Each visit makes the sign-in last 30 days more in the cloud: this browser's copy of its end follows.
        ask: () =>
          getMe(token).then(
            (me) => {
              if (me.endsAt) renewSession({ token, email: me.email, endsAt: me.endsAt });
              return null;
            },
            (error: unknown) => problemOf(error).code,
          ),
        ownSite: () =>
          fetch("/api/version", { method: "HEAD", cache: "no-store" }).then(
            () => true,
            () => false,
          ),
        back: () => answers.refresh(0),
      }),
      signOut() {
        endSession("chosen");
        void signOut(token).then((heard) => {
          if (!heard) signedOutHereOnly();
        });
      },
    };
  });
  return { token, email, ...made };
}

function SignedIn({ session, children }: { session: Session; children: ReactNode }) {
  const admin = useAdminOf(session);
  const { token, answers, actions, connection } = admin;

  // However a sign-in ends, nothing of it is left for whoever signs in next: no link, no place in a list, no message.
  useEffect(
    () => () => {
      notices.clear();
      listMemory.forget();
      sentLinks.forget();
    },
    [],
  );

  // The cloud's own words end a sign-in, whichever call they came with. Silence never does.
  useEffect(
    () =>
      watchCalls((call) => {
        if (call.token !== token) return;
        if (call.code === "unauthorized") endSession("ended", token);
        else connection.heard(call.code);
      }),
    [token, connection],
  );
  useEffect(() => {
    void connection.check();
  }, [connection]);

  // While somebody is silent it asks again by itself, as soon as there is a reason to and now and then.
  const silent = useSyncExternalStore(connection.subscribe, connection.read, () => FINE).state !== "fine";
  useEffect(() => {
    const look = () => void connection.check();
    window.addEventListener("offline", look);
    if (!silent) return () => window.removeEventListener("offline", look);
    const lookInFront = () => {
      if (document.visibilityState === "visible") look();
    };
    const timer = window.setInterval(lookInFront, AGAIN_MS);
    window.addEventListener("online", look);
    document.addEventListener("visibilitychange", lookInFront);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("offline", look);
      window.removeEventListener("online", look);
      document.removeEventListener("visibilitychange", lookInFront);
    };
  }, [silent, connection]);

  // Back after a while: what is on the screen is old.
  useEffect(() => {
    const look = () => {
      if (document.visibilityState === "visible") answers.refresh(AWAY_MS);
    };
    document.addEventListener("visibilitychange", look);
    window.addEventListener("focus", look);
    return () => {
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("focus", look);
    };
  }, [answers]);

  // Another page: a question that was not answered was about the page before, and the menu's number is asked for again.
  const pathname = usePathname();
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    actions.moved();
    answers.refresh(FRESH_MS);
  }, [pathname, actions, answers]);

  return (
    <AdminContext value={admin}>
      <QuickSearchProvider>
        <Frame admin={admin}>{children}</Frame>
      </QuickSearchProvider>
    </AdminContext>
  );
}

/** The frame round every page: the menu, the page, and what is said and asked. The styles decide its shape from the window (src/app/frame.css). */
function Frame({ admin, children }: { admin: Admin; children: ReactNode }) {
  const main = useRef<HTMLElement>(null);
  // Drawn in the browser only, once it is known who is there, so it can be read.
  const [folded, setFolded] = useState(readFolded);
  const isBehind = useNewVersion();

  useEffect(watchKeyboard, []);
  useEffect(() => {
    window.addEventListener("popstate", backStep.moved);
    return () => window.removeEventListener("popstate", backStep.moved);
  }, []);

  function fold() {
    const before = main.current?.getBoundingClientRect().left ?? 0;
    flushSync(() => setFolded(!folded));
    saveFolded(!folded);
    const page = main.current;
    if (!page || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // The page has its new width at once, and glides to its new place.
    const moved = before - page.getBoundingClientRect().left;
    page.animate([{ transform: `translateX(${moved}px)` }, { transform: "none" }], { duration: 320, easing: "cubic-bezier(0.65, 0, 0.25, 1)" });
  }

  return (
    <div className="shell" data-folded={folded || undefined}>
      <a className="skip-link" href="#main">
        Skip to the page
      </a>
      <SideMenu folded={folded} onFold={fold} />
      <main ref={main} id="main" className="main" tabIndex={-1}>
        <div className="page">
          <ConnectionLine connection={admin.connection} />
          {children}
        </div>
      </main>
      <BottomBar />
      <Notices />
      <p className="sr-only" role="status">
        {isBehind ? "A new version is ready. Update is in the menu." : null}
      </p>
      <Questions actions={admin.actions} />
    </div>
  );
}

/** The frame before it is known who is there. */
function BareShell() {
  return (
    <div className="shell">
      <BareMenu />
      <main id="main" className="main" />
    </div>
  );
}
