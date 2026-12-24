/**
 * Whether J and K move through the Inbox. They do until Dan switches them off
 * under Show, because speech software and a hand on the keyboard can press them
 * by mistake (WCAG 2.1.4). Kept in this browser, beside the sign-in.
 */
const KEY = "dan.admin.letter-keys";

export function readLetterKeys(): boolean {
  try {
    return window.localStorage.getItem(KEY) !== "off";
  } catch {
    // Storage can be switched off.
    return true;
  }
}

export function saveLetterKeys(on: boolean) {
  try {
    if (on) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, "off");
  } catch {
    // It stays as it is until the app is loaded again.
  }
}
