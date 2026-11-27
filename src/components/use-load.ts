"use client";

import { useCallback, useEffect, useState } from "react";
import { useAdmin } from "./shell";

/** Loads something with the admin's token; `reload` after an action. */
export function useLoad<T>(load: (token: string) => Promise<T>, key: string = "") {
  const admin = useAdmin();
  const [data, setData] = useState<T | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const { token, explain } = admin;
  useEffect(() => {
    let live = true;
    load(token)
      .then((next) => {
        if (!live) return;
        setData(next);
        setProblem(null);
      })
      .catch((error: unknown) => {
        if (live) setProblem(explain(error));
      });
    return () => {
      live = false;
    };
    // `load` is a fresh arrow each render; `key` says when it asks for something else.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, explain, key, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, problem, reload, admin };
}
