import type { Session } from "./api";

/*
 * How the app on an iPhone's home screen gets its sign-in (DAN-227). It has a
 * storage of its own, empty at first, and Google's button does not work there.
 * The one thing that comes along when Safari puts a page on the home screen is
 * that site's cookies (iOS 17.2 and later).
 *
 * So while the page "Put on this phone" is open in Safari, the sign-in is in a
 * cookie as well. The app takes it out at its first start, keeps it as every
 * browser here does (src/lib/session.ts), and throws the cookie away. It goes
 * to this app's own host only, over HTTPS, and only with that one page; it is
 * gone when Dan leaves the page, and after an hour in any case.
 */
export const HAND_OVER_PATH = "/put-on-this-phone";

const NAME = "__Secure-dan-admin-sign-in";
const SECONDS = 60 * 60;

function cookie(value: string, seconds: number): string {
  return `${NAME}=${value}; Path=${HAND_OVER_PATH}; Max-Age=${seconds}; SameSite=Strict; Secure`;
}

/** What to give `document.cookie` to put the sign-in there. */
export function handOverCookie({ token, email, endsAt }: Session): string {
  return cookie(encodeURIComponent(JSON.stringify({ token, email, endsAt })), SECONDS);
}

/** What to give `document.cookie` to take it away again. */
export const NO_HAND_OVER = cookie("", 0);

/** The sign-in as it was stored, out of all cookies of the page. Null when it did not come along. */
export function handedOver(cookies: string): string | null {
  for (const part of cookies.split(";")) {
    const at = part.indexOf("=");
    if (part.slice(0, at).trim() !== NAME) continue;
    try {
      return decodeURIComponent(part.slice(at + 1).trim()) || null;
    } catch {
      return null;
    }
  }
  return null;
}

type AppleNavigator = Navigator & { standalone?: boolean };

/** An iPhone or an iPad: only their browsers know this word. An iPad calls itself a Mac in every other way. */
export function isApple(): boolean {
  return "standalone" in window.navigator;
}

/** Opened from the home screen, or as an app on a computer: not a page in a browser. */
export function isInstalled(): boolean {
  return (window.navigator as AppleNavigator).standalone === true || window.matchMedia("(display-mode: standalone)").matches;
}

/** What the page for it is called. An iPad calls itself a Mac. */
export function putOnThis(): string {
  return /iPhone|iPod/.test(window.navigator.userAgent) ? "Put on this phone" : "Put on this iPad";
}

/** Another browser on an iPhone or an iPad: it can put a page on the home screen too, but the cookies come along from Safari only. */
export function isOtherBrowser(userAgent: string): boolean {
  return /\b(CriOS|FxiOS|EdgiOS|OPiOS|OPT|DuckDuckGo|GSA|YaBrowser|Brave)\b/.test(userAgent);
}
