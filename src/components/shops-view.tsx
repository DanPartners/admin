"use client";

import { Plus, Store } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRef, useState, type MouseEvent } from "react";
import type { Known } from "@/lib/answers";
import { backStep } from "@/lib/back-step";
import { DEMOS, SHOPS, USAGES } from "@/lib/questions";
import { kindOf, type ShopKind } from "@/lib/shop";
import { filtersOn, inOtherTabs, inTab, parseShopsView, shopsPath, withoutFilters, type ShopsView as View } from "@/lib/shops-list";
import { DemosList, MissingDemos } from "./demos-list";
import { Head } from "./head";
import { NewDemo } from "./new-demo";
import { NewTestShop } from "./new-test-shop";
import { SearchField } from "./search-field";
import { ShopsLeftToDo } from "./shops-left-to-do";
import { ShopsList, type Empty } from "./shops-list";
import type { TabCount } from "./tabs";
import { Button, buttonClass } from "./ui";
import { useAnswer } from "./use-answer";
import { useListPlace } from "./use-list-place";

const TABS: { value: ShopKind; label: string }[] = [
  { value: "real", label: "Real" },
  { value: "test", label: "Test" },
  { value: "demo", label: "Demo" },
];

/**
 * Every shop there is, in three tabs: the real ones, the test shops and the
 * demos (DAN-227). The tab, the filters and the order are in the address, so
 * Back undoes one and a number on Home opens the list behind it. What is typed
 * is not: it can be an email.
 */
export function ShopsView() {
  const view = parseShopsView(useSearchParams());
  const address = shopsPath(view);
  const isDemo = view.show === "demo";
  const shops = useAnswer(SHOPS);
  const usages = useAnswer(isDemo ? null : USAGES);
  const demos = useAnswer(DEMOS);
  const place = useListPlace("/shops", address, (isDemo ? demos : shops).data !== undefined);
  const { typed, setTyped } = place;
  const page = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  // Each opening of a form is a new one, so it starts empty. The one before it may still be at work.
  const [forms, setForms] = useState({ test: 0, demo: 0 });

  function show(next: View) {
    const path = shopsPath(next);
    if (path !== address) backStep.show(path);
  }

  /** From the words of an empty list, which go as rows come. With keys the focus then needs a place. */
  function look(event: MouseEvent, next: View, words: string) {
    setTyped(words);
    show(next);
    if (event.detail > 0) return;
    const to = next.show === view.show ? "input[type=search]" : `.tab[data-value="${next.show}"]`;
    // The tabs are there twice, for two widths. The one that is not shown takes no focus.
    page.current?.querySelectorAll<HTMLElement>(to).forEach((one) => one.focus());
  }

  const newTest = () => setForms({ ...forms, test: forms.test + 1 });
  const newDemo = () => setForms({ ...forms, demo: forms.demo + 1 });

  const tab = isDemo ? demos.data : shops.data?.filter((shop) => kindOf(shop) === view.show);
  const others = inOtherTabs({ shops: shops.data, usages: usages.data ?? null, demos: demos.data }, view, typed);
  const isNarrowed = typed.trim() !== "" || filtersOn(view) > 0;
  const empty: Empty =
    isNarrowed && (tab?.length || others.length > 0)
      ? {
          icon: Store,
          words: <NothingFits typed={typed.trim()} hasFilters={filtersOn(view) > 0} />,
          action: (
            <div className="list-ways">
              <Button onClick={(event) => look(event, withoutFilters(view), "")}>Clear</Button>
              {others.map((other) => (
                <Button key={other.show} onClick={(event) => look(event, inTab(view, other.show), typed)}>
                  {other.count.toLocaleString("en-GB")} in {TABS.find(({ value }) => value === other.show)?.label}
                </Button>
              ))}
            </div>
          ),
        }
      : noneYet(view.show, newTest);

  return (
    <div ref={page} className="stack">
      <Head
        title="Shops"
        tabs={{
          label: "Which shops",
          value: view.show,
          options: TABS.map((one) => ({ ...one, count: one.value === "demo" ? numberIn(demos) : numberIn(shops, (shop) => kindOf(shop) === one.value) })),
          onChoose: (next) => show(inTab(view, next)),
          testId: "shop-tabs",
        }}
        actions={
          view.show === "test" ? (
            <NewButton words="New test shop" onPress={newTest} testId="make-test-shop" />
          ) : isDemo ? (
            <NewButton words="New demo shop" onPress={newDemo} testId="create-demo" />
          ) : null
        }
      />
      <ShopsLeftToDo />
      {isDemo ? (
        <>
          <MissingDemos demos={demos.data} shops={shops.data} />
          <div className="filters">
            <div className="filter-bar">
              <SearchField ref={field} label="Name or address" text={typed} onText={setTyped} testId="shop-search" />
            </div>
          </div>
          <DemosList view={view} demos={demos} place={place} onOrder={(order) => show({ ...view, ...order })} empty={empty} />
        </>
      ) : (
        <ShopsList view={view} shops={shops} usages={usages} place={place} onShow={show} onNewTest={newTest} empty={empty} />
      )}
      {forms.test > 0 ? <NewTestShop key={`test ${forms.test}`} /> : null}
      {forms.demo > 0 ? <NewDemo key={`demo ${forms.demo}`} /> : null}
    </div>
  );
}

/** How many there are behind a tab, whatever is typed or chosen. */
function numberIn<T>({ data, problem }: Known<T[]>, isIn: (one: T) => boolean = () => true): TabCount {
  return data ? data.filter(isIn).length : problem ? "failed" : null;
}

/** The page's own button: in words, and round on a phone. */
function NewButton({ words, onPress, testId }: { words: string; onPress: () => void; testId: string }) {
  return (
    <>
      <Button variant="accent" className="not-on-phone" onClick={onPress} data-testid={testId}>
        <Plus size={18} aria-hidden />
        {words}
      </Button>
      <button type="button" className="round on-phone" aria-label={words} onClick={onPress}>
        <Plus size={18} aria-hidden />
      </button>
    </>
  );
}

function NothingFits({ typed, hasFilters }: { typed: string; hasFilters: boolean }) {
  return (
    <span data-testid="no-shop-matches">
      {typed ? (
        <>
          Nothing here fits “{typed}”{hasFilters ? " and the filters" : ""}.
        </>
      ) : (
        "No shop here fits the filters."
      )}
    </span>
  );
}

/** A tab with nothing in it at all: how the first one gets there. */
function noneYet(show: ShopKind, onNewTest: () => void): Empty {
  if (show === "demo") return { icon: Store, words: <span data-testid="no-demos">No demo yet. Make the built-in ones first: each new demo is a copy of one that is there.</span> };
  if (show === "test") return { icon: Store, words: <span data-testid="no-shops">No test shop yet.</span>, action: <Button onClick={onNewTest}>New test shop</Button> };
  return {
    icon: Store,
    words: <span data-testid="no-shops">No shop yet. A real shop joins with an invite.</span>,
    action: (
      <Link href="/people" className={buttonClass()}>
        Go to People
      </Link>
    ),
  };
}
