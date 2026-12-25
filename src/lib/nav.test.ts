import { describe, expect, it } from "vitest";
import { DAILY, isOpenItem, MORE, pageName } from "./nav";

const ALL = [...DAILY, ...MORE];

describe("the menu", () => {
  it("has Slashie's places, four daily ones, so that a phone has room for them and More", () => {
    expect(DAILY.map((item) => item.label)).toEqual(["Home", "Inbox", "Shops", "People"]);
    expect(MORE.map((item) => item.label)).toEqual(["Activity", "Terms", "AI keys"]);
    expect(ALL.filter((item) => item.waiting).map((item) => item.label)).toEqual(["Inbox"]);
  });

  it("marks one page at a time, on the pages that belong to it too", () => {
    const open = (pathname: string) => ALL.filter((item) => isOpenItem(item, pathname)).map((item) => item.label);
    expect(open("/")).toEqual(["Home"]);
    expect(open("/inbox")).toEqual(["Inbox"]);
    expect(open("/shops/lotus-house")).toEqual(["Shops"]);
    expect(open("/people/2k9x")).toEqual(["People"]);
    expect(open("/shopsome")).toEqual([]);
    // The keys of Ask AI are a tab of AI keys. Its own page is on no list.
    expect(open("/ai/keys")).toEqual(["AI keys"]);
    expect(open("/ai")).toEqual([]);
  });

  it("names the page that Back goes to", () => {
    expect(["/", "/inbox", "/shops", "/shops/lotus-house", "/people/2k9x", "/ai-keys", "/ai/keys", "/ai", "/nowhere"].map(pageName)).toEqual([
      "Home",
      "Inbox",
      "Shops",
      "the shop",
      "the person",
      "AI keys",
      "AI keys",
      "Ask AI",
      null,
    ]);
  });
});
