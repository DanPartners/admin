"use client";

import { Search } from "lucide-react";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { DEMOS, DOMAINS, SHOPS, WAITLIST } from "@/lib/questions";
import { domainHits, HITS_SHOWN, inviteHit, pageHits, personHits, shopHits, withOpened, type Hit } from "@/lib/search";
import { useAdmin } from "./admin-context";
import { inviteSomeone } from "./asks";
import { FindBox, type FindProblem, type HitGroup } from "./find-box";
import { Layer } from "./layer";
import { useAnswer } from "./use-answer";
import { useNow } from "./use-now";

type QuickSearch = {
  show: () => void;
  /** A shop or a person was opened, so the search can offer it again. */
  opened: (hit: Hit) => void;
};

const QuickSearchContext = createContext<QuickSearch>({ show: () => {}, opened: () => {} });

/** What was opened, the newest first. The pages that add to it do not read it. */
const LastOpenedContext = createContext<readonly Hit[]>([]);

/** One search for the whole app (DAN-227). Ctrl K, or ⌘ K, opens it from any page. */
export function QuickSearchProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  // It stays in view for a moment while it leaves. Opened again by then, it starts empty all the same.
  const [box, setBox] = useState({ open, times: 0 });
  if (box.open !== open) setBox({ open, times: box.times + (open ? 1 : 0) });
  // Shops and people: in this tab's memory only, and gone when Dan signs out.
  const [last, setLast] = useState<Hit[]>([]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "k" && event.key !== "K") return;
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      event.preventDefault();
      // Not over a question that waits for its answer.
      setOpen((now) => !now && !document.querySelector("dialog[open]"));
    }
    // On the way down: a layer keeps to itself what is pressed in it.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  const value = useMemo<QuickSearch>(() => ({ show: () => setOpen(true), opened: (hit) => setLast((list) => withOpened(list, hit)) }), []);

  return (
    <QuickSearchContext value={value}>
      <LastOpenedContext value={last}>
        {children}
        <Layer open={open} onClose={() => setOpen(false)} kind="search" label="Search" testId="search">
          <SearchBox key={box.times} onClose={() => setOpen(false)} />
        </Layer>
      </LastOpenedContext>
    </QuickSearchContext>
  );
}

/** For the page of a shop or a person, once it is known who or what it is. */
export function useOpened(hit: Hit | null | undefined) {
  const { opened } = useContext(QuickSearchContext);
  // The page makes a new one each time it is drawn. What counts is what it says.
  const known = hit ? JSON.stringify(hit) : null;
  useEffect(() => {
    if (known) opened(JSON.parse(known) as Hit);
  }, [known, opened]);
}

/** A row in the menu, or a round button at the top of every page on a phone. */
export function SearchButton({ compact = false }: { compact?: boolean }) {
  const { show } = useContext(QuickSearchContext);
  if (compact) {
    return (
      <button type="button" className="round" aria-label="Search" onClick={show} data-testid="open-search">
        <Search size={18} aria-hidden />
      </button>
    );
  }
  const isMac = /mac/i.test(navigator.platform);
  return (
    <button type="button" className="menu-row menu-find" aria-keyshortcuts={isMac ? "Meta+K" : "Control+K"} onClick={show} data-testid="open-search">
      <Search size={18} aria-hidden />
      <span className="menu-label">Search</span>
      <kbd aria-hidden>{isMac ? "⌘K" : "Ctrl K"}</kbd>
    </button>
  );
}

function SearchBox({ onClose }: { onClose: () => void }) {
  const { actions } = useAdmin();
  const now = useNow();
  const last = useContext(LastOpenedContext);
  const [text, setText] = useState("");
  const shops = useAnswer(SHOPS);
  const demos = useAnswer(DEMOS);
  const waitlist = useAnswer(WAITLIST);
  const domains = useAnswer(DOMAINS);
  const lists = [
    { what: "Shops", known: shops },
    { what: "Demo shops", known: demos },
    { what: "People", known: waitlist },
    { what: "Domains", known: domains },
  ];

  const wanted = text.trim();
  const found = wanted ? hitsFor(wanted) : null;

  function hitsFor(typed: string): HitGroup[] {
    const inShops = shopHits(shops.data ?? [], demos.data ?? [], typed);
    const inPeople = personHits(waitlist.data ?? [], shops.data ?? [], typed, now);
    // Somebody who has joined opens their shop. When that is found already, once is enough.
    const people = inPeople.filter((hit) => !inShops.some((shop) => shop.href === hit.href));
    // Only once everybody is known can it say that nobody has this email.
    const everybody = shops.data && waitlist.data ? [...shops.data.map((shop) => shop.ownerEmail), ...waitlist.data.map((entry) => entry.email)] : null;
    const invite = everybody ? inviteHit(typed, everybody) : null;
    return [
      { name: "Shops", hits: inShops.slice(0, HITS_SHOWN) },
      { name: "People", hits: people.slice(0, HITS_SHOWN) },
      { name: "Domains on their way", hits: domainHits(domains.data ?? [], typed).slice(0, HITS_SHOWN) },
      { name: "Go to", hits: [...(invite ? [invite] : []), ...pageHits(typed)] },
    ];
  }

  return (
    <FindBox
      label="Search shops, people, domains and pages"
      placeholder="Shop, email, address or domain"
      text={text}
      onText={setText}
      groups={
        found ?? [
          { name: "Opened last", hits: last },
          { name: "Go to", hits: pageHits("") },
        ]
      }
      loading={lists.some(({ known }) => known.data === undefined && !known.problem)}
      problem={wanted ? whatFailed(lists) : null}
      onPick={(hit) => {
        onClose();
        if (hit.email) actions.ask(inviteSomeone(hit.email));
      }}
      onClose={onClose}
    />
  );
}

/** What was never read. The others are searched all the same. */
function whatFailed(lists: { what: string; known: { data: unknown; problem: string | null; busy: boolean; reload: () => void } }[]): FindProblem | null {
  const failed = lists.filter(({ known }) => known.data === undefined && known.problem);
  if (failed.length === 0) return null;
  const [first, ...others] = failed.map(({ what }) => what);
  const what = others.length > 0 ? `${[first, ...others.slice(0, -1).map((one) => one.toLowerCase())].join(", ")} and ${others.at(-1)?.toLowerCase()}` : first;
  return { text: `${what} could not be searched.`, busy: failed.some(({ known }) => known.busy), retry: () => failed.forEach(({ known }) => known.reload()) };
}
