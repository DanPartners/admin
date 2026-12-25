import { Clock, FileText, House, Inbox, KeyRound, Sparkles, Store, Users, type LucideIcon } from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** It carries the number of things that wait for Dan. */
  waiting?: boolean;
  /** What its page was called before DAN-227, and other words Dan may look for. Search finds it by these too. */
  also?: string;
  /** The address of its other tab, where that is not in this one's. */
  tab?: string;
};

/** Dan's own keys at AI providers, which Ask AI runs on (DAN-281). */
export const PROVIDER_KEYS_PATH = "/ai/keys";

/** What Dan opens every day. On a phone it is the bar at the foot, so four at the most. */
export const DAILY: readonly NavItem[] = [
  { href: "/", label: "Home", icon: House, also: "overview" },
  { href: "/inbox", label: "Inbox", icon: Inbox, waiting: true },
  { href: "/shops", label: "Shops", icon: Store },
  { href: "/people", label: "People", icon: Users, also: "waiting list waitlist" },
];

/** The rest. Under a finger it is behind More. */
export const MORE: readonly NavItem[] = [
  { href: "/activity", label: "Activity", icon: Clock, also: "log history" },
  { href: "/terms", label: "Terms", icon: FileText },
  { href: "/ai-keys", label: "AI keys", icon: KeyRound, also: "mcp", tab: PROVIDER_KEYS_PATH },
];

/** It opens beside every page (DAN-281), so the menu has a button for it. This is the page it has to itself. */
export const ASK_AI: NavItem = { href: "/ai", label: "Ask AI", icon: Sparkles, also: "assistant chat" };

/** Whether the open page is this one, or one that belongs to it, as a shop does to Shops. */
export function isOpenItem({ href, tab }: Pick<NavItem, "href" | "tab">, pathname: string): boolean {
  return pathname === href || pathname === tab || (href !== "/" && pathname.startsWith(`${href}/`));
}

/** What a page is called after "Back to". Null for one with no name of its own. */
export function pageName(pathname: string): string | null {
  if (/^\/shops\/[^/]+$/.test(pathname)) return "the shop";
  if (/^\/people\/[^/]+$/.test(pathname)) return "the person";
  return [...DAILY, ...MORE, ASK_AI].find((item) => isOpenItem(item, pathname))?.label ?? null;
}
