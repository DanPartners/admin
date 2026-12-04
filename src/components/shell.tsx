"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext } from "react";
import { AdminError, signOut } from "@/lib/api";
import { saveSession, useSession } from "@/lib/session";
import { SignIn } from "./sign-in";

const NAV = [
  { href: "/", label: "Overview" },
  { href: "/shops", label: "Shops" },
  { href: "/demos", label: "Demo shops" },
  { href: "/domains", label: "Own domains" },
  { href: "/waitlist", label: "Waiting list" },
  { href: "/terms", label: "Terms" },
  { href: "/activity", label: "Activity" },
  { href: "/ai-keys", label: "AI keys" },
];

type Admin = {
  token: string;
  email: string;
  /** Turns an error into words; a sign-in that ended signs out. */
  explain: (error: unknown) => string;
};

const AdminContext = createContext<Admin | null>(null);

export function useAdmin(): Admin {
  const admin = useContext(AdminContext);
  if (!admin) throw new Error("useAdmin outside the admin shell");
  return admin;
}

/** Every page: signed in, or the sign-in screen. */
export function Shell({ children }: { children: React.ReactNode }) {
  const session = useSession();
  const path = usePathname();
  const explain = useCallback((error: unknown) => {
    if (error instanceof AdminError) {
      if (error.code === "unauthorized") saveSession(null);
      return error.message;
    }
    return "Something went wrong. Try again.";
  }, []);
  if (!session) return <SignIn />;
  return (
    <AdminContext.Provider value={{ token: session.token, email: session.email, explain }}>
      <div className="min-h-dvh">
        <header className="border-b-[3px] border-ink bg-paper-raised">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
            <Link href="/" className="flex items-baseline gap-2">
              <span className="font-wordmark text-3xl leading-none">Dan</span>
              <span className="font-display text-sm font-medium tracking-[0.18em] text-accent uppercase">Admin</span>
            </Link>
            <nav className="flex flex-wrap gap-1" aria-label="Admin">
              {NAV.map((item) => {
                const here = item.href === "/" ? path === "/" : path.startsWith(item.href);
                return (
                  <Link key={item.href} href={item.href} className={`px-3 py-2 font-display text-sm ${here ? "bg-ink text-paper" : "hover:bg-paper-deep"}`} aria-current={here ? "page" : undefined}>
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <div className="ml-auto flex items-center gap-3 text-sm">
              <span className="text-ink-soft" data-testid="signed-in-as">
                {session.email}
              </span>
              <button
                type="button"
                className="cursor-pointer underline"
                onClick={() => {
                  void signOut(session.token);
                  saveSession(null);
                }}
              >
                Sign out
              </button>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
      </div>
    </AdminContext.Provider>
  );
}
