"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef, useState } from "react";
import { AdminError, signInAdmin } from "@/lib/api";
import { isApple, isInstalled, putOnThis } from "@/lib/hand-over";
import { saveSession, useWhyOut, type WhyOut } from "@/lib/session";
import { LoadError } from "./load-error";
import { DanMark } from "./mark";
import { Button, Problem, TextField } from "./ui";
import { useTitle } from "./use-title";

const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";
/** A stand-in for Google, for local runs and tests only. Never in a production build. */
const STAND_IN = process.env.NODE_ENV !== "production" ? (process.env.NEXT_PUBLIC_DAN_STAND_IN_GOOGLE ?? "") : "";

/** Google's script has not come after this long: something holds it up, and no error says so. */
const GOOGLE_MS = 10_000;

/** The cloud was not reached. What it says of a call like this is about an action that may have been done, and a sign-in is not one. */
const SILENT: readonly string[] = ["unreachable", "no_answer", "bad_answer"];

type GoogleId = {
  accounts: {
    id: {
      initialize: (config: { client_id: string; callback: (answer: { credential?: string }) => void; auto_select?: boolean; ux_mode?: "popup" }) => void;
      renderButton: (el: HTMLElement, options: Record<string, unknown>) => void;
    };
  };
};

const googleOf = () => (window as unknown as { google?: GoogleId }).google;

/** Why Dan is here again, when it was not Dan's own wish. The page that was open opens again after it. */
const WHY: Record<WhyOut, { text: string; className: string } | null> = {
  ended: { text: "Your sign-in has ended. Sign in again, and the page you were on opens.", className: "notice-warn" },
  here_only: { text: "You are signed out here, but Dan's cloud did not hear it. To be sure, sign in again and press Sign out everywhere.", className: "notice-bad" },
  chosen: null,
};

/**
 * Sign in with Google (RK, 27 Nov 2026, DAN-46). Google's own button gives
 * an ID token; the cloud checks it and accepts only the admin emails it
 * lists. Nothing here decides who may sign in.
 */
export function SignIn() {
  const button = useRef<HTMLDivElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hasNoButton, setHasNoButton] = useState(false);
  // Only for the stand-in: a production build does not have the address.
  const [standInEmail, setStandInEmail] = useState(process.env.NODE_ENV !== "production" ? "admin@slashie.app" : "");
  const out = useWhyOut();
  const why = out ? WHY[out] : null;

  // It stands in the place of any page, so the page's name would say something that is not so.
  useTitle("Sign in");

  const withToken = useCallback(async (idToken: string) => {
    setBusy(true);
    setProblem(null);
    try {
      saveSession(await signInAdmin(idToken));
    } catch (error) {
      const isSilent = error instanceof AdminError && SILENT.includes(error.code);
      setProblem(isSilent ? "Dan's cloud could not be reached. Try again." : error instanceof AdminError ? error.message : "Sign-in did not work. Try again.");
    } finally {
      setBusy(false);
    }
  }, []);

  const showGoogle = useCallback(() => {
    const google = googleOf();
    if (!google || !button.current || !CLIENT_ID) return;
    setHasNoButton(false);
    google.accounts.id.initialize({
      client_id: CLIENT_ID,
      ux_mode: "popup",
      callback: ({ credential }) => {
        if (credential) void withToken(credential);
      },
    });
    google.accounts.id.renderButton(button.current, { theme: "outline", size: "large", text: "signin_with", shape: "rectangular", width: 280 });
  }, [withToken]);

  useEffect(() => {
    showGoogle();
    if (!CLIENT_ID) return;
    const timer = window.setTimeout(() => setHasNoButton(!googleOf()), GOOGLE_MS);
    return () => window.clearTimeout(timer);
  }, [showGoogle]);

  return (
    <main className="sign-in">
      <div className="sign-in-brand">
        <DanMark size={56} title="Dan" />
        <p className="sign-in-name">Dan</p>
        <p className="sign-in-tag">Admin</p>
      </div>
      <section className="card">
        <div className="sign-in-card">
          <h1>Sign in to Dan&apos;s admin</h1>
          {why ? (
            <p className={why.className} data-testid="why-out">
              {why.text}
            </p>
          ) : null}
          <p>For Dan only. Sign in with the Google account Dan uses for admin.</p>
          <div className="sign-in-google" ref={button} data-testid="google-button" />
          {CLIENT_ID ? (
            <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" onLoad={showGoogle} onError={() => setHasNoButton(true)} />
          ) : (
            <p className="notice" data-testid="no-google-client">
              No Google client is set up for this admin app (NEXT_PUBLIC_GOOGLE_CLIENT_ID).
            </p>
          )}
          {hasNoButton ? (
            <LoadError onRetry={() => window.location.reload()} testId="no-google-button">
              Google&apos;s sign-in button did not come. Is there a connection, and does nothing in this browser block accounts.google.com?
            </LoadError>
          ) : null}
          {isApple() && isInstalled() ? (
            <p className="notice" data-testid="sign-in-in-safari">
              Google&apos;s button may do nothing in this app. Then open admin.dan.partners in Safari, sign in, and choose {putOnThis()} under More. That makes a new app that is signed in, and you can delete this one.
            </p>
          ) : null}
          {busy ? <p role="status">Checking with the Dan cloud…</p> : null}
          {problem ? <Problem>{problem}</Problem> : null}
          <p className="meta" data-testid="stay-signed-in">
            You stay signed in on this browser until 30 days after you last use it. On a shared computer, sign out when you finish.
          </p>
        </div>
      </section>
      {STAND_IN ? (
        <form
          className="card"
          onSubmit={(event) => {
            event.preventDefault();
            void fetch(`${STAND_IN}/token?email=${encodeURIComponent(standInEmail)}`)
              .then((r) => r.json() as Promise<{ idToken: string }>)
              .then((r) => withToken(r.idToken))
              .catch(() => setProblem("The stand-in for Google did not answer."));
          }}
          data-testid="stand-in-sign-in"
        >
          <div className="sign-in-card">
            <p className="meta">Local runs only: the stand-in for Google.</p>
            <TextField label="Email" name="email" value={standInEmail} onChange={(e) => setStandInEmail(e.target.value)} />
            <Button type="submit" variant="ink" aria-disabled={busy || undefined}>
              Sign in with the stand-in
            </Button>
          </div>
        </form>
      ) : null}
      {/* The one page of this app that anybody can open: whose it is (DAN-289). */}
      <p className="meta" data-testid="company-line">
        Dan Partners is a trading name of Slashie Ltd, registered in England and Wales, company no. 17276315. Registered office: 66 Paul Street, London, EC2A 4NA.
      </p>
    </main>
  );
}
