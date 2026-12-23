"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef, useState } from "react";
import { AdminError, signInAdmin } from "@/lib/api";
import { saveSession } from "@/lib/session";
import { DanMark } from "./mark";
import { Button, Problem, TextField } from "./ui";

const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";
/** A stand-in for Google, for local runs and tests only. Never in a production build. */
const STAND_IN = process.env.NODE_ENV !== "production" ? (process.env.NEXT_PUBLIC_DAN_STAND_IN_GOOGLE ?? "") : "";

type GoogleId = {
  accounts: {
    id: {
      initialize: (config: { client_id: string; callback: (answer: { credential?: string }) => void; auto_select?: boolean; ux_mode?: "popup" }) => void;
      renderButton: (el: HTMLElement, options: Record<string, unknown>) => void;
    };
  };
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
  const [standInEmail, setStandInEmail] = useState("admin@slashie.app");

  const withToken = useCallback(async (idToken: string) => {
    setBusy(true);
    setProblem(null);
    try {
      saveSession(await signInAdmin(idToken));
    } catch (error) {
      setProblem(error instanceof AdminError ? error.message : "Sign-in did not work. Try again.");
    } finally {
      setBusy(false);
    }
  }, []);

  const showGoogle = useCallback(() => {
    const google = (window as unknown as { google?: GoogleId }).google;
    if (!google || !button.current || !CLIENT_ID) return;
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
  }, [showGoogle]);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-12">
      <div className="flex items-end gap-4">
        <DanMark size={76} title="Dan" />
        <div className="min-w-0 pb-1">
          <p className="text-sm tracking-[0.06em] text-accent-ink">admin.dan.partners</p>
          <p className="font-wordmark text-6xl leading-none">Dan</p>
        </div>
      </div>
      <section className="section-card mt-8">
        <h1 className="type-section">Sign in to Dan&apos;s admin</h1>
        <p className="mt-2">For Dan only. Sign in with the Google account Dan uses for admin.</p>
        <div className="mt-5 min-h-11" ref={button} data-testid="google-button" />
        {CLIENT_ID ? (
          <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" onLoad={showGoogle} />
        ) : (
          <p className="notice type-hint text-ink-soft" data-testid="no-google-client">
            No Google client is set up for this admin app (NEXT_PUBLIC_GOOGLE_CLIENT_ID).
          </p>
        )}
        {busy ? (
          <p className="mt-4 text-ink-soft" role="status">
            Checking with the Dan cloud…
          </p>
        ) : null}
        <Problem>{problem}</Problem>
        <p className="mt-5 type-hint text-ink-soft" data-testid="stay-signed-in">
          You stay signed in on this browser until 30 days after you last use it. On a shared computer, sign out when you finish.
        </p>
      </section>
      {STAND_IN ? (
        <form
          className="tile mt-6 space-y-4 p-5"
          onSubmit={(event) => {
            event.preventDefault();
            void fetch(`${STAND_IN}/token?email=${encodeURIComponent(standInEmail)}`)
              .then((r) => r.json() as Promise<{ idToken: string }>)
              .then((r) => withToken(r.idToken))
              .catch(() => setProblem("The stand-in for Google did not answer."));
          }}
          data-testid="stand-in-sign-in"
        >
          <p className="type-hint text-ink-soft">Local runs only: the stand-in for Google.</p>
          <TextField label="Email" name="email" value={standInEmail} onChange={(e) => setStandInEmail(e.target.value)} />
          <Button type="submit" variant="ink" disabled={busy}>
            Sign in with the stand-in
          </Button>
        </form>
      ) : null}
    </main>
  );
}
