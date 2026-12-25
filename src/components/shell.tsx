"use client";

import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createActions } from "@/lib/action";
import { createAnswers, FRESH_MS, problemOf } from "@/lib/answers";
import { getMe, signOut, watchCalls, type Session } from "@/lib/api";
import { backStep, dropOldStep } from "@/lib/back-step";
import { AGAIN_MS, createConnection, FINE } from "@/lib/connection";
import { readFolded, saveFolded } from "@/lib/folded-menu";
import { BESIDE } from "@/lib/frame";
import { HAND_OVER_PATH, isApple, isInstalled } from "@/lib/hand-over";
import { watchKeyboard } from "@/lib/keyboard";
import { listMemory } from "@/lib/list-memory";
import { ASK_AI } from "@/lib/nav";
import { useNewVersion, watchVersion } from "@/lib/new-version";
import { notices } from "@/lib/notices";
import { sentLinks } from "@/lib/sent-links";
import { endSession, isSignedInWith, renewSession, signedOutHereOnly, useSession, whyOut } from "@/lib/session";
import { startWorker } from "@/lib/worker";
import { Questions } from "./action";
import { AdminContext, type Admin } from "./admin-context";
import { AskAiProvider, useAskAi, useAskAiState } from "./ask-ai";
import { AskAiDrawer } from "./ask-ai-drawer";
import { ConnectionLine } from "./connection-line";
import { Notices } from "./notices";
import { OpeningLine } from "./opening-line";
import { QuickSearchProvider } from "./quick-search";
import { BareMenu, BottomBar, SideMenu } from "./side-menu";
import { SignIn } from "./sign-in";
import { useMediaQuery } from "./use-media-query";

/** Away for longer than this, and what is on the screen is asked for again. */
const AWAY_MS = 60_000;
/** The app's own site is asked for a few letters. When that takes longer, this device has no connection to speak of. */
const OWN_SITE_MS = 5_000;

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
  // Here and not in the frame: a sign-out from the menu takes the frame away, and the menu's step with it.
  useEffect(() => {
    window.addEventListener("popstate", backStep.moved);
    dropOldStep();
    return () => window.removeEventListener("popstate", backStep.moved);
  }, []);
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
        const done = await run(token);
        // The sign-in has ended meanwhile. What came of it is not for whoever signs in next, so nobody hears of it.
        return isSignedInWith(token) ? done : new Promise<T>(() => {});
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
        go(path, inPlace) {
          // In the place of a page whose shop or person is gone, once the question's own step is out of the way.
          if (inPlace) backStep.after(() => router.replace(path));
          // The question holds a step of the browser's history: the new page takes that one.
          else if (backStep.follow()) router.replace(path);
          else router.push(path);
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
          fetch("/api/version", { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(OWN_SITE_MS) }).then(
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

  // However a sign-in ends, nothing of it is left for whoever signs in next: no link, no place in a list, no message. See `act` for what comes later.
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
      <AskAiProvider>
        <QuickSearchProvider>
          <Frame admin={admin}>{children}</Frame>
        </QuickSearchProvider>
      </AskAiProvider>
    </AdminContext>
  );
}

/** The frame round every page: the menu, the page, Ask AI beside it, and what is said and asked. The styles decide its shape from the window (src/app/frame.css). */
function Frame({ admin, children }: { admin: Admin; children: ReactNode }) {
  const main = useRef<HTMLElement>(null);
  // Drawn in the browser only, once it is known who is there, so it can be read.
  const [folded, setFolded] = useState(readFolded);
  const isBehind = useNewVersion();
  const { isAsking, isCovered, closeAskAi } = useAskAiFrame();

  useEffect(watchKeyboard, []);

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
    <div
      className="shell"
      data-folded={folded || undefined}
      data-asking={isAsking ? (isCovered ? "over" : "beside") : undefined}
      onClick={(event) => {
        // The dimmed page beside the drawer: nothing in it can be pressed, so a press on it is one on the frame. Not the second one of a double click.
        if (isCovered && event.target === event.currentTarget && event.detail <= 1) closeAskAi();
      }}
    >
      <a
        className="skip-link"
        href="#main"
        inert={isCovered}
        onClick={(event) => {
          // Not by the address: it would be a step in the browser's history.
          event.preventDefault();
          main.current?.focus();
        }}
      >
        Skip to the page
      </a>
      <SideMenu folded={folded} onFold={fold} inert={isCovered} />
      <main ref={main} id="main" className="main" tabIndex={-1} inert={isCovered}>
        <div className="page">
          <ConnectionLine connection={admin.connection} />
          {children}
        </div>
      </main>
      {isAsking ? <AskAiDrawer isBeside={!isCovered} /> : null}
      <BottomBar inert={isCovered} />
      <Suspense>
        <OpeningLine />
      </Suspense>
      <Notices inert={isCovered} />
      <p className="sr-only" role="status">
        {isBehind ? "A new version is ready. Update is in the menu." : null}
      </p>
      <Questions actions={admin.actions} />
    </div>
  );
}

/** Whether Ask AI is open here, and whether it covers the page or has room beside it. */
function useAskAiFrame() {
  const pathname = usePathname();
  const { close } = useAskAi();
  const hasRoom = useMediaQuery(BESIDE);
  // Its own page has the same chat.
  const isAsking = useAskAiState((state) => state.isOpen) && pathname !== ASK_AI.href;

  // Another page came up under it: that is what Dan wants to see. Beside a page it stays.
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    if (!window.matchMedia(BESIDE).matches) close();
  }, [pathname, close]);

  return { isAsking, isCovered: isAsking && !hasRoom, closeAskAi: close };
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
