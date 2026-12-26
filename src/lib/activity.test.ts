import { describe, expect, it } from "vitest";
import { daysOf, dayWords, logLines, logPath, LOG_VIEW, parseLogView, reachWords, shownLines, tabOf, whatOf, whatOptions, whoOf, type LogView } from "./activity";
import { ACTIVITY_LINES, type Activity } from "./api";
import { ACTION_WORDS } from "./format";

const NOW = Date.parse("2026-12-24T12:00:00Z");
const DAN = "dan@admin.example";
const KEY = "AI key Office computer, made by dan@admin.example";

const line = (action: string, more: Partial<Activity> = {}): Activity => ({ at: "2026-12-24T10:00:00Z", email: DAN, action, shop: null, detail: "", ...more });

const PLACES = [
  { id: "a1", name: "Lotus House", addressName: "lotus-house" },
  // It took the address name of a shop that was removed.
  { id: "c3", name: "New Mill", addressName: "old-mill" },
  { id: "d4", name: "Pearl Party", addressName: "pearl-party" },
];

const LOG = [
  line("signed_in"),
  line("set_plan", { shop: "a1", detail: "pro" }),
  line("removed_shop", { shop: "b2", detail: "Fish at Sea at old-mill" }),
  line("menu_draft", { shop: "a1", email: KEY, detail: "Saved a menu draft with 42 items (3 still need a price, 2 to check). Nothing was published." }),
  line("made_test_shop", { shop: "b2", detail: "Fish at Sea at old-mill, from pearl-party, basic" }),
  line("demo_subdomain", { shop: "d4", detail: "https://pearl-party.dan.partners on" }),
  line("closed_shop", { shop: "b2" }),
  line("remade_demos", { email: "the Dan cloud", detail: "Pearl Party at pearl-party" }),
  line("invited", { detail: "mei@lotus.example" }),
  line("invited"),
  line("signed_out_everywhere", { detail: "3 sign-ins ended" }),
  line("closed_shop", { shop: "e5" }),
];

const LINES = logLines(LOG, PLACES);
const found = (view: Partial<LogView>, typed = "") => shownLines(LINES, { ...LOG_VIEW, ...view }, typed).map(({ entry }) => entry.action);

describe("a line of the log", () => {
  it("names the shop by its id, and never by an address name that another shop has now", () => {
    expect(LINES[1]).toMatchObject({ words: "Changed the plan", shop: PLACES[0], name: "Lotus House", detail: "Dan Pro" });
    expect(LINES[2]).toMatchObject({ words: "Removed a shop for good", shop: null, name: "Fish at Sea", detail: "at old-mill" });
  });

  it("names a shop that has gone in its other lines too, and by its id when nothing says its name", () => {
    expect(LINES[6]).toMatchObject({ words: "Suspended the shop", shop: null, name: "Fish at Sea", detail: "" });
    expect(LINES[4]).toMatchObject({ name: "Fish at Sea", detail: "at old-mill, from pearl-party, Dan Basic" });
    expect(LINES[11]).toMatchObject({ shop: null, name: "Shop e5" });
  });

  it("keeps a note whole when it begins with another name", () => {
    const [renamed] = logLines([line("created_demo", { shop: "d4", detail: "Pearl Party Two at pearl-two, copied from demo" })], PLACES);
    expect(renamed).toMatchObject({ name: "Pearl Party", detail: "Pearl Party Two at pearl-two, copied from demo" });
  });

  it("is about no shop when the cloud noted none", () => {
    expect(LINES[7]).toMatchObject({ shop: null, name: null, detail: "Pearl Party at pearl-party" });
    expect(LINES[8]).toMatchObject({ name: null, detail: "mei@lotus.example" });
    expect(LINES[9].detail).toBe("somebody who has since left the list");
  });

  it("counts a file of a shop's orders among what was done with shops (DAN-318)", () => {
    expect(whatOf(line("made_orders_file"))).toBe("shops");
  });

  it("shows the cloud's own word for an action that has no words yet", () => {
    expect(logLines([line("sent_a_postcard")], [])[0].words).toBe("Sent a postcard");
    expect(whatOf(line("sent_a_postcard"))).toBe("other");
  });

  it("has a name of its own, also when two are of the same moment", () => {
    expect(new Set(LINES.map(({ key }) => key)).size).toBe(LOG.length);
    expect(logLines([line("set_deal", { at: "2026-12-24T11:00:00Z" }), ...LOG], PLACES).slice(1).map(({ key }) => key)).toEqual(LINES.map(({ key }) => key));
  });

  it("knows who did it", () => {
    expect([DAN, KEY, "the Dan cloud"].map((email) => whoOf({ email }))).toEqual(["dan", "key", "cloud"]);
  });
});

describe("what can be chosen", () => {
  it("has a place for every action that has words", () => {
    const placed = Object.keys(ACTION_WORDS).filter((action) => tabOf({ action }) === "changes" && whatOf({ action }) === "other");
    expect(placed).toEqual([]);
  });

  it("offers Something else only while there is such a line", () => {
    expect(whatOptions(LOG).map(({ value }) => value)).not.toContain("other");
    expect(whatOptions([...LOG, line("sent_a_postcard")]).at(-1)).toEqual({ value: "other", label: "Something else" });
  });

  it("keeps sign-ins apart from changes", () => {
    expect(found({ tab: "sign-ins" })).toEqual(["signed_in", "signed_out_everywhere"]);
    expect(found({})).toHaveLength(LOG.length - 2);
  });

  it("filters by what and by who, together", () => {
    expect(found({ what: "demos" })).toEqual(["demo_subdomain", "remade_demos"]);
    expect(found({ who: "key" })).toEqual(["menu_draft"]);
    expect(found({ who: "cloud", what: "demos" })).toEqual(["remade_demos"]);
    expect(found({ who: "key", what: "demos" })).toEqual([]);
  });

  it("finds what is on the screen: the words, the shop, the note and who", () => {
    expect(found({}, "suspended fish")).toEqual(["closed_shop"]);
    expect(found({}, "42 items")).toEqual(["menu_draft"]);
    expect(found({}, "dan pro lotus")).toEqual(["set_plan"]);
    expect(found({}, "mei@lotus")).toEqual(["invited"]);
    expect(found({}, "office computer")).toEqual(["menu_draft"]);
    expect(found({}, "https://order.dan.partners/lotus-house")).toEqual(["set_plan", "menu_draft"]);
    expect(found({}, "postcard")).toEqual([]);
  });
});

describe("the address of the log", () => {
  const view = (query: string) => parseLogView(new URLSearchParams(query));

  it("has nothing in it for all of the changes", () => {
    expect(logPath()).toBe("/activity");
    expect(view("")).toEqual(LOG_VIEW);
  });

  it("holds the tab and the filters, there and back", () => {
    for (const one of [{ what: "domains" }, { who: "key" }, { what: "demos", who: "cloud" }, { tab: "sign-ins" }] as Partial<LogView>[]) {
      expect(view(logPath(one).split("?")[1])).toEqual({ ...LOG_VIEW, ...one });
    }
    expect(logPath({ what: "domains", who: "key" })).toBe("/activity?what=domains&who=key");
  });

  it("leaves out what it does not know, and filters where there is nothing to filter", () => {
    expect(view("what=cats&who=me&tab=all")).toEqual(LOG_VIEW);
    expect(view("tab=sign-ins&who=key")).toEqual({ ...LOG_VIEW, tab: "sign-ins" });
    expect(logPath({ tab: "sign-ins", what: "terms", who: "dan" })).toBe("/activity?tab=sign-ins");
  });
});

describe("days as headings", () => {
  it("keeps the order of the cloud, which gives the newest first", () => {
    const [today, ...more] = daysOf(LINES, NOW);
    expect(today.lines).toEqual(LINES);
    expect(more).toEqual([]);
  });

  it("puts lines under London's day, not the clock's of the cloud", () => {
    // 23:30 in the cloud's own time is 00:30 in a London summer.
    const summer = ["2026-07-02T10:00:00Z", "2026-07-01T23:30:00Z", "2026-07-01T22:30:00Z"].map((at) => line("set_plan", { at }));
    const days = daysOf(logLines(summer, []), Date.parse("2026-07-02T12:00:00Z"));
    expect(days.map(({ words, lines }) => [words, lines.length])).toEqual([
      ["Today", 2],
      ["Yesterday", 1],
    ]);
  });

  it("says a day in words, with its year when that is another one", () => {
    expect(dayWords("2026-12-24", "2026-12-24")).toBe("Today");
    expect(dayWords("2026-12-23", "2026-12-24")).toBe("Yesterday");
    expect(dayWords("2026-12-22", "2026-12-24")).toBe("Tuesday 22 December");
    expect(dayWords("2025-12-24", "2026-12-24")).toBe("Wednesday 24 December 2025");
    // The clocks changed, so that day had 23 hours.
    expect(dayWords("2026-03-29", "2026-03-30")).toBe("Yesterday");
    expect(dayWords("2026-12-31", "2027-01-01")).toBe("Yesterday");
    expect(dayWords("-", "2026-12-24")).toBe("-");
  });
});

describe("how far back it goes", () => {
  it("says so when the cloud gave no more, and when that is all", () => {
    expect(reachWords([])).toBeNull();
    expect(reachWords(LOG)).toBe("That is all of the log. It begins on 24 Dec 2026, 10:00.");
    const full = Array.from({ length: ACTIVITY_LINES }, () => line("signed_in", { at: "2026-12-01T09:00:00Z" }));
    expect(reachWords(full)).toBe("The last 500 lines of the log, changes and sign-ins together, back to 1 Dec 2026, 09:00.");
  });
});
