"use client";

import { useSyncExternalStore } from "react";
import type { Session } from "./api";

/*
 * The admin's sign-in, for this browser tab only (sessionStorage): closing
 * the tab signs out, and the cloud ends it after 12 hours anyway.
 */
const KEY = "dan.admin.session";
const listeners = new Set<() => void>();
let cached: { raw: string | null; session: Session | null } = { raw: null, session: null };

function read(): Session | null {
  if (typeof window === "undefined") return null;
  let raw: string | null = null;
  try {
    raw = window.sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
  if (raw === cached.raw) return cached.session;
  let session: Session | null = null;
  try {
    const parsed = raw ? (JSON.parse(raw) as Session) : null;
    session = parsed && typeof parsed.token === "string" && typeof parsed.email === "string" && Date.parse(parsed.endsAt) > Date.now() ? parsed : null;
  } catch {
    session = null;
  }
  cached = { raw, session };
  return session;
}

export function saveSession(session: Session | null) {
  try {
    if (session) window.sessionStorage.setItem(KEY, JSON.stringify(session));
    else window.sessionStorage.removeItem(KEY);
  } catch {
    // Private mode: the sign-in lasts for this page only.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSession(): Session | null {
  return useSyncExternalStore(subscribe, read, () => null);
}
