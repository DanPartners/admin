"use client";

import { useSyncExternalStore } from "react";
import type { Session } from "./api";
import { handedOver, isApple, isInstalled, NO_HAND_OVER } from "./hand-over";

/*
 * The admin's sign-in, kept in this browser (localStorage) and shared by its
 * tabs (RK, 4 Dec 2026, DAN-124). The cloud ends it 30 days after it was last
 * used; the shell keeps `endsAt` current from the cloud. Signing out in one
 * tab signs out the others. Before DAN-124 it was kept for one tab only
 * (sessionStorage): such a sign-in is moved over once, so nobody is signed out.
 */
const KEY = "dan.admin.session";
const listeners = new Set<() => void>();
let cached: { raw: string | null; session: Session | null } = { raw: null, session: null };
let moved = false;

/**
 * Why nobody is signed in, for the sign-in page to say (DAN-227). In this
 * tab's memory only.
 * - `ended`: 30 days without use, or signed out everywhere from another device.
 * - `chosen`: Dan signed out, here or in another tab.
 * - `here_only`: Dan signed out while the cloud did not hear it, so the
 *   sign-in lives on there until it ends by itself.
 */
export type WhyOut = "ended" | "chosen" | "here_only";
let why: WhyOut | null = null;

/** A stored sign-in, if it is one and has not ended by `now`. */
export function parseSession(raw: string | null, now: number = Date.now()): Session | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<Session> | null;
    return parsed && typeof parsed.token === "string" && typeof parsed.email === "string" && typeof parsed.endsAt === "string" && Date.parse(parsed.endsAt) > now
      ? { token: parsed.token, email: parsed.email, endsAt: parsed.endsAt }
      : null;
  } catch {
    return null;
  }
}

/** Moves a sign-in into the browser's storage, once: one the old version kept for one tab, or one that came along from Safari. */
function moveIn() {
  if (moved) return;
  moved = true;
  try {
    const old = window.sessionStorage.getItem(KEY);
    if (old !== null) window.sessionStorage.removeItem(KEY);
    const found = old ?? fromSafari();
    if (found !== null && parseSession(found) && !parseSession(window.localStorage.getItem(KEY))) window.localStorage.setItem(KEY, found);
  } catch {
    // Storage is blocked: nothing to move.
  }
}

/** Only for the app on an iPhone's home screen: in Safari itself the cookie is left for the app that Dan is about to make. */
function fromSafari(): string | null {
  if (!isApple() || !isInstalled()) return null;
  const found = handedOver(document.cookie);
  if (found !== null) document.cookie = NO_HAND_OVER;
  return found;
}

function read(): Session | null {
  if (typeof window === "undefined") return null;
  moveIn();
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return cached.session;
  }
  if (raw === cached.raw) return cached.session;
  cached = { raw, session: parseSession(raw) };
  return cached.session;
}

/** Keeps a new sign-in. */
export function saveSession(session: Session) {
  why = null;
  keep(session);
}

/** The cloud says when this sign-in ends now. Nothing is kept once Dan has signed out, or in with another. */
export function renewSession(session: Session) {
  if (read()?.token === session.token) keep(session);
}

/**
 * Forgets the sign-in in this browser, and remembers why. With a `token` only
 * while that is still the one: an answer that comes late says nothing about a
 * newer sign-in, nor about why Dan has left.
 */
export function endSession(because: WhyOut, token?: string) {
  if (token !== undefined && read()?.token !== token) return;
  why = because;
  keep(null);
}

/** Signed out, and the cloud's answer came later: it did not hear it. */
export function signedOutHereOnly() {
  if (read()) return;
  why = "here_only";
  for (const listener of listeners) listener();
}

export function whyOut(): WhyOut | null {
  // One that was over before the app opened is still there, and no longer read.
  return why ?? (read() === null && cached.raw !== null ? "ended" : null);
}

function keep(session: Session | null) {
  try {
    if (session) window.localStorage.setItem(KEY, JSON.stringify(session));
    else window.localStorage.removeItem(KEY);
  } catch {
    // Private mode or blocked storage: the sign-in lasts for this page only.
    const raw = session ? JSON.stringify(session) : null;
    cached = { raw, session };
  }
  for (const listener of listeners) listener();
}

/** Another tab signed in or out. */
function onStorage(event: StorageEvent) {
  if (event.key !== KEY && event.key !== null) return;
  why = event.newValue ? null : "chosen";
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

/** Undefined on the server and for the first moment here: only the browser knows. */
export function useSession(): Session | null | undefined {
  return useSyncExternalStore<Session | null | undefined>(subscribe, read, () => undefined);
}

export function useWhyOut(): WhyOut | null {
  return useSyncExternalStore(subscribe, whyOut, () => null);
}
