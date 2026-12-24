"use client";

import { Share } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { handOverCookie, isApple, isInstalled, isOtherBrowser, NO_HAND_OVER, putOnThis } from "@/lib/hand-over";
import { useSession } from "@/lib/session";
import { Card } from "./card";
import { Head } from "./head";

/** The cookie lasts an hour from when it was written last: so it is an hour from when Dan presses Add. */
const AGAIN_MS = 60_000;

/**
 * Puts Dan admin on the home screen of an iPhone, signed in (DAN-227). Only
 * while this page is open is the sign-in where the new app can find it: see
 * src/lib/hand-over.ts. Everywhere else the browser has a button of its own
 * for it, and the app shares the browser's sign-in.
 */
export function PutOnPhoneView() {
  const router = useRouter();
  const session = useSession();
  const installed = isInstalled();
  const other = isApple() && isOtherBrowser(window.navigator.userAgent);
  const canHandOver = isApple() && !installed && !other;

  // The app opens this page by itself at its first start, and has its sign-in by now.
  useEffect(() => {
    if (installed) router.replace("/");
  }, [installed, router]);

  useEffect(() => {
    if (!canHandOver || !session) return;
    const put = () => {
      if (document.visibilityState === "visible") document.cookie = handOverCookie(session);
    };
    const takeAway = () => {
      document.cookie = NO_HAND_OVER;
    };
    put();
    const timer = window.setInterval(put, AGAIN_MS);
    document.addEventListener("visibilitychange", put);
    window.addEventListener("pageshow", put);
    window.addEventListener("pagehide", takeAway);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", put);
      window.removeEventListener("pageshow", put);
      window.removeEventListener("pagehide", takeAway);
      takeAway();
    };
  }, [canHandOver, session]);

  if (installed) return null;
  return (
    <div className="stack">
      <Head title={isApple() ? putOnThis() : "Put on a phone"}>
        <p>Dan admin gets an icon on the home screen, and opens as an app of its own.</p>
      </Head>
      {canHandOver ? <InSafari /> : <Elsewhere isOther={other} />}
    </div>
  );
}

function InSafari() {
  return (
    <Card title="With this page open" testId="put-on-phone">
      <div className="card-body">
        <ol className="list-decimal space-y-3 pl-5">
          <li>
            Press Share <Share size={16} className="inline align-[-2px]" aria-hidden /> in Safari. If you do not see it, it is behind the three dots.
          </li>
          <li>Press Add to Home Screen, further down the list. Leave Open as Web App on.</li>
          <li>Press Add, and open Dan admin from the home screen within an hour. You are signed in there.</li>
        </ol>
      </div>
      <p className="card-note">
        It is the same sign-in as here: signing out in one signs out the other. Whoever can open this phone can open Dan admin, so keep a passcode on it. It needs iOS 17.2 or later.
      </p>
    </Card>
  );
}

function Elsewhere({ isOther }: { isOther: boolean }) {
  return (
    <Card title={isOther ? "Open this page in Safari" : "On this device"} testId="put-elsewhere">
      <div className="card-body">
        {isOther ? (
          <p>Only Safari takes your sign-in along to the home screen. Open admin.dan.partners in Safari, sign in, and choose {putOnThis()} under More.</p>
        ) : (
          <p>
            This page is for an iPhone or an iPad. Here the browser does it by itself: in Chrome or Edge with the button at the end of the address, on an Android phone with Install app in the browser&apos;s menu. The app
            has the same sign-in as the browser.
          </p>
        )}
      </div>
    </Card>
  );
}
