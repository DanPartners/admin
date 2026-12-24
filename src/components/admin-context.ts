"use client";

import { createContext, useContext } from "react";
import type { Actions } from "@/lib/action";
import type { Answers } from "@/lib/answers";
import type { Watch } from "@/lib/connection";

/** What every page of a signed-in Dan can use. The frame makes it (shell.tsx), once for each sign-in. */
export type Admin = {
  token: string;
  email: string;
  /** What the cloud has answered. A page reads it with `useAnswer`. */
  answers: Answers;
  /** Who is silent, if anybody. */
  connection: Watch;
  /** The question before every action: `actions.ask({ title: "Suspend Lotus House?", … })`. */
  actions: Actions;
  /** Does something with the sign-in, for a form that asks nothing more. What is on the screen is read again after it. */
  act: <T>(run: (token: string) => Promise<T>) => Promise<T>;
  signOut: () => void;
};

export const AdminContext = createContext<Admin | null>(null);

export function useAdmin(): Admin {
  const admin = useContext(AdminContext);
  if (!admin) throw new Error("useAdmin outside the admin shell");
  return admin;
}
