"use client";

import { useSyncExternalStore } from "react";
import type { Session } from "./api";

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

/** Moves a sign-in the old version kept for one tab into the browser's storage. */
function moveFromTab() {
  if (moved) return;
  moved = true;
  try {
    const old = window.sessionStorage.getItem(KEY);
    if (old === null) return;
    window.sessionStorage.removeItem(KEY);
    if (window.localStorage.getItem(KEY) === null && parseSession(old)) window.localStorage.setItem(KEY, old);
  } catch {
    // Storage is blocked: nothing to move.
  }
}

function read(): Session | null {
  if (typeof window === "undefined") return null;
  moveFromTab();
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

export function saveSession(session: Session | null) {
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

export function useSession(): Session | null {
  return useSyncExternalStore(subscribe, read, () => null);
}
