"use client";

import { useEffect, useRef, useState } from "react";
import { listMemory, stepNow } from "@/lib/list-memory";

export type ListPlace = ReturnType<typeof useListPlace>;

/**
 * A list as Dan left it: what was typed over it, and the row that was opened,
 * which has the focus again, so that the keys go on from there. The browser puts
 * the page back where it was after its own Back. A Back link that the browser
 * does not know of leads to the row that was opened instead.
 */
export function useListPlace(
  /** The list's own address, such as `/shops`. */
  root: string,
  /** The same with what the list shows now. */
  address: string,
  /** Its rows are there, so that one of them can be found. */
  hasRows: boolean,
) {
  const [typed, setTyped] = useState(() => listMemory.wordsOf(root, stepNow()));
  const [openedId, setOpenedId] = useState(() => listMemory.openedIn(root));
  const isBack = useRef(listMemory.wasAt(stepNow()));

  useEffect(() => {
    listMemory.left(root, address, typed, stepNow());
  }, [root, address, typed]);

  useEffect(() => {
    if (!hasRows) return;
    const isByLink = listMemory.cameBackTo(root);
    if (!isByLink && !isBack.current) return;
    isBack.current = false;
    const row = document.querySelector("[data-opened]");
    if (isByLink) row?.scrollIntoView({ block: "center", behavior: "instant" });
    // Only if nothing on the page has it yet.
    const holder = document.activeElement;
    if (holder === document.body || holder?.id === "main") row?.querySelector<HTMLElement>(".row-name")?.focus({ preventScroll: true });
  }, [root, hasRows]);

  function open(id: string) {
    listMemory.open(root, id);
    setOpenedId(id);
  }

  return { typed, setTyped, openedId, open };
}
