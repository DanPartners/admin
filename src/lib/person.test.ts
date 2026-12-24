import { describe, expect, it } from "vitest";
import type { WaitingAnswers, WaitingEntry } from "./api";
import {
  askedWords,
  cameOn,
  formAfterWords,
  inviteEnds,
  nameOf,
  newest,
  noWords,
  onPeopleTab,
  parsePeopleView,
  peopleOf,
  peopleOrders,
  peoplePath,
  peopleRows,
  personCode,
  personMark,
  personName,
  personPath,
  personState,
  rowMark,
  rowPath,
  SHOP_KINDS,
  shopKindOf,
  shortCode,
  standingOf,
  tabOf,
  waitsForDan,
  waitsSince,
  WISHES,
  wishWords,
  wouldLike,
  type OwnedShop,
} from "./person";

const NOW = Date.parse("2026-12-24T12:00:00Z");
const daysAgo = (days: number) => new Date(NOW - days * 86_400_000).toISOString();
const said = (days: number, more: Partial<WaitingAnswers> = {}): WaitingAnswers => ({ at: daysAgo(days), shopType: "", shopName: "", pos: "", services: [], heardFrom: "", message: "", ...more });
const person = (more: Partial<WaitingEntry> = {}): WaitingEntry => ({ email: "mei@lotus.example", askedAt: daysAgo(3), lastSentAt: daysAgo(3), invitedAt: null, askedAgainAt: null, shopId: null, shopRemoved: false, answers: [], ...more });
const shop = (more: Partial<OwnedShop> = {}): OwnedShop => ({ id: "s1", name: "Lotus House", addressName: "lotus-house", ownerEmail: "mei@lotus.example", createdAt: daysAgo(12), status: "open", test: false, ...more });
/** The list that an address asks for, by the emails in it. */
const listed = (address: string, waitlist: WaitingEntry[], shops: OwnedShop[] = [], typed = "") =>
  peopleRows(peopleOf(waitlist, shops), parsePeopleView(new URL(address, "https://admin.example").searchParams), typed, NOW).map((row) => row.person.email);

describe("where a person stands", () => {
  it("goes from asked to invited to joined", () => {
    expect(personState(person(), NOW)).toBe("waiting");
    expect(personState(person({ invitedAt: daysAgo(2) }), NOW)).toBe("invited");
    expect(personState(person({ invitedAt: daysAgo(2), shopId: "s1" }), NOW)).toBe("joined");
  });

  it("ends an invite after 14 days, to the minute", () => {
    expect(inviteEnds({ invitedAt: "2026-12-10T12:00:00Z" })).toBe(NOW);
    expect(personState(person({ invitedAt: "2026-12-10T12:01:00Z" }), NOW)).toBe("invited");
    expect(personState(person({ invitedAt: "2026-12-10T12:00:00Z" }), NOW)).toBe("ended");
  });

  it("puts somebody who asked again back among those who wait, from that day (DAN-268)", () => {
    const again = person({ askedAt: daysAgo(40), invitedAt: daysAgo(30), lastSentAt: daysAgo(2), askedAgainAt: daysAgo(2) });
    expect(personState(again, NOW)).toBe("again");
    expect(waitsForDan(again)).toBe(true);
    expect(waitsSince(again)).toBe(daysAgo(2));
    expect(personMark(again, NOW)).toEqual({ text: "Asked again 22 Dec", tone: "warn" });
  });

  it("does not wait for Dan once there is an invite or a shop", () => {
    expect(waitsForDan(person())).toBe(true);
    expect(waitsForDan(person({ invitedAt: daysAgo(20) }))).toBe(false);
    // An owner who sends the form is not somebody to invite.
    expect(waitsForDan(person({ shopId: "s1" }))).toBe(false);
  });

  it("says when the shop they made is gone, and lets them ask again", () => {
    const gone = person({ invitedAt: daysAgo(60), shopRemoved: true });
    expect(personState(gone, NOW)).toBe("removed");
    expect(personMark(gone, NOW).text).toBe("Had a shop, removed");
    expect(personState({ ...gone, askedAgainAt: daysAgo(1) }, NOW)).toBe("again");
  });

  it("is said in a few words", () => {
    expect(personMark(person(), NOW)).toEqual({ text: "Waiting 3 days", tone: "warn" });
    expect(personMark(person({ invitedAt: daysAgo(5) }), NOW).text).toBe("Invite ends in 9 days");
    expect(personMark(person({ invitedAt: daysAgo(13.5) }), NOW).text).toBe("Invite ends within a day");
    expect(personMark(person({ invitedAt: new Date(NOW + 20_000).toISOString() }), NOW).text).toBe("Invite ends in 14 days");
    expect(personMark(person({ invitedAt: daysAgo(15) }), NOW)).toEqual({ text: "Invite ended 23 Dec", tone: "warn" });
    expect(personMark(person({ shopId: "s1" }), NOW)).toEqual({ text: "Joined", tone: "ok" });
  });
});

describe("how somebody came on the list", () => {
  it("is that they asked, only when they did", () => {
    expect(cameOn(person(), NOW)).toBe("Asked 21 Dec");
    expect(cameOn(person({ lastSentAt: null }), NOW)).toBe("Asked 21 Dec");
    // Dan's own invite puts them on the list at that moment.
    expect(cameOn(person({ lastSentAt: null, invitedAt: daysAgo(3) }), NOW)).toBe("Invited by Dan");
    // From before the form's time was kept: nobody can say which it was.
    expect(cameOn(person({ lastSentAt: null, invitedAt: daysAgo(1) }), NOW)).toBe("On the list since 21 Dec");
    expect(cameOn(person({ lastSentAt: null, invitedAt: daysAgo(1), answers: [said(3)] }), NOW)).toBe("Asked 21 Dec");
  });
});

describe("what somebody wrote", () => {
  it("gives them their shop's name, from the newest answer that has one", () => {
    const entry = person({ answers: [said(1, { message: "Me again." }), said(3, { shopName: " Lotus House ", services: ["Order at the table"] })] });
    expect(personName(entry)).toBe("Lotus House");
    expect(personName(person())).toBe("mei@lotus.example");
    expect(newest(entry, "message")).toBe("Me again.");
    expect(wouldLike(entry)).toEqual(["Order at the table"]);
  });

  it("is not taken for the newest when they sent the form once more", () => {
    const three = [said(9), said(10), said(11)];
    expect(formAfterWords(person({ lastSentAt: daysAgo(2), answers: three }))).toEqual({ at: daysAgo(2), isFull: true });
    expect(formAfterWords(person({ lastSentAt: daysAgo(2), answers: [said(9)] }))).toEqual({ at: daysAgo(2), isFull: false });
    expect(formAfterWords(person({ lastSentAt: daysAgo(2), answers: [said(2), ...three.slice(1)] }))).toBeNull();
    expect(formAfterWords(person())).toBeNull();
  });

  it("says why there is nothing of it", () => {
    expect(noWords(person())).toBe("They left only an email.");
    expect(noWords(person({ lastSentAt: null, invitedAt: daysAgo(3) }))).toBe("They have not sent the form.");
    // From before the form's time was kept.
    expect(noWords(person({ lastSentAt: null, invitedAt: daysAgo(1) }))).toBe("Nothing from them is kept.");
  });
});

describe("the code in an address", () => {
  it("is short, the same each time, and never the email", () => {
    expect(personPath("mei@lotus.example")).toBe(`/people/${personCode(" Mei@Lotus.example ")}`);
    expect(personCode("mei@lotus.example")).toMatch(/^[0-9a-z]{8,11}$/);
    expect(personPath("mei@lotus.example")).not.toContain("mei");
  });

  it("tells ten thousand people apart", () => {
    const codes = new Set(Array.from({ length: 10_000 }, (_, at) => shortCode(`owner${at}@shop.example`)));
    expect(codes.size).toBe(10_000);
  });
});

describe("what stands first on somebody's own page", () => {
  const title = (more: Partial<WaitingEntry>, theirs: OwnedShop | null = null) => standingOf(person(more), theirs, NOW).title;

  it("is what waits for Dan, and since when", () => {
    expect(standingOf(person(), null, NOW)).toMatchObject({ title: "Waiting for an invite, 3 days", isDans: true });
    expect(title({ askedAt: new Date(NOW - 5000).toISOString() })).toBe("Waiting for an invite");
    expect(title({ invitedAt: daysAgo(30), askedAgainAt: daysAgo(1) })).toBe("Waiting for a new invite, 1 day");
    expect(standingOf(person({ invitedAt: daysAgo(15) }), null, NOW)).toMatchObject({ title: "Invite ended on 23 Dec", isDans: true });
  });

  it("is what waits for them, or that nothing does", () => {
    expect(standingOf(person({ invitedAt: daysAgo(5) }), null, NOW)).toMatchObject({ title: "Invite ends on 2 Jan 2027", isDans: false });
    expect(standingOf(person({ invitedAt: daysAgo(60), shopRemoved: true }), null, NOW)).toMatchObject({ title: "Had a shop, removed", isDans: false });
    expect(title({ shopId: "s1" }, shop())).toBe("Joined on 12 Dec");
    expect(title({ shopId: "s1" }, shop({ status: "closed" }))).toBe("Has a suspended shop");
    // Before the shops are read.
    expect(title({ shopId: "s1" })).toBe("Joined");
  });
});

describe("beside the tag over what they wrote", () => {
  it("is the kind of shop, and when they asked", () => {
    expect(askedWords(person({ askedAt: "2026-12-23T11:02:00Z", answers: [said(1, { shopType: "Restaurant" })] }), NOW)).toBe("Restaurant · asked 23 Dec, 11:02");
    expect(askedWords(person({ askedAt: "2026-12-03T09:00:00Z", lastSentAt: null, invitedAt: daysAgo(2) }), NOW)).toBe("on the list since 3 Dec, 09:00");
    // The tag says it: they never asked.
    expect(askedWords(person({ askedAt: daysAgo(2), lastSentAt: null, invitedAt: daysAgo(2) }), NOW)).toBe("");
  });
});

describe("who is in the list", () => {
  it("is everybody who asked, and the owner of every real shop, once", () => {
    const waitlist = [person({ shopId: "s1", invitedAt: daysAgo(20) }), person({ email: "tony@wok.example" })];
    const shops = [
      shop({ ownerEmail: "Mei@Lotus.example" }),
      shop({ id: "s2", name: "Tea Leaf", ownerEmail: "owner@tea.example" }),
      shop({ id: "s3", name: "Test Stall", ownerEmail: "mock@dan.example", test: true }),
      shop({ id: "s4", name: "No owner", ownerEmail: null }),
    ];
    expect(peopleOf(waitlist, shops).map(({ email, entry }) => [email, entry !== null])).toEqual([
      ["mei@lotus.example", true],
      ["tony@wok.example", true],
      ["owner@tea.example", false],
    ]);
  });

  it("is on one tab beside Everyone, or on none", () => {
    const on = (more: Partial<WaitingEntry>, shops: OwnedShop[] = []) => tabOf(peopleOf([person(more)], shops)[0], NOW);
    expect([on({}), on({ invitedAt: daysAgo(30), askedAgainAt: daysAgo(1) }), on({ invitedAt: daysAgo(1) }), on({ invitedAt: daysAgo(30) })]).toEqual(["waiting", "waiting", "invited", "invited"]);
    expect(on({ shopId: "s1" }, [shop()])).toBe("joined");
    expect(on({ shopId: "s1" })).toBe("joined");
    // Their shop was removed for good, or is one that Dan made to test with.
    expect(on({ invitedAt: daysAgo(60), shopRemoved: true })).toBeNull();
    expect(on({ shopId: "s1" }, [shop({ test: true })])).toBeNull();
  });

  it("goes by the name of the shop now, and leads to it once they have joined", () => {
    const joined = peopleOf([person({ shopId: "s1", answers: [said(3, { shopName: "Lotus" })] })], [shop()])[0];
    expect([nameOf(joined), rowPath(joined, NOW), rowMark(joined, NOW).text]).toEqual(["Lotus House", "/shops/lotus-house", "Joined 12 Dec"]);
    const unread = peopleOf([person({ shopId: "s1" })], [])[0];
    expect([rowPath(unread, NOW), rowMark(unread, NOW).text]).toEqual(["/shops/s1", "Joined"]);
    const waits = peopleOf([person({ answers: [said(3, { shopName: "Lotus" })] })], [shop({ ownerEmail: "other@lotus.example" })]);
    expect(waits.map((one) => [nameOf(one), rowPath(one, NOW)])).toEqual([
      ["Lotus", personPath("mei@lotus.example")],
      ["Lotus House", "/shops/lotus-house"],
    ]);
  });

  it("says that a shop is suspended or only a test, whose owner has a page here", () => {
    const row = (more: Partial<OwnedShop>) => peopleOf([person({ shopId: "s1" })], [shop(more)])[0];
    expect(rowMark(row({ status: "closed" }), NOW)).toEqual({ text: "Has a suspended shop", tone: "bad" });
    expect([rowMark(row({ test: true }), NOW).text, rowPath(row({ test: true }), NOW)]).toEqual(["Has a test shop", personPath("mei@lotus.example")]);
  });
});

describe("what they answered, in short", () => {
  it("is one of the choices on the website's form, or Something else", () => {
    const kind = (shopType: string) => shopKindOf(person({ answers: [said(1, { shopType })] }))?.label;
    expect([kind("Stall"), kind("Café"), kind("A bus with a kitchen"), kind("")]).toEqual(["Stall", "Cafe", "Something else", undefined]);
  });

  it("puts what they would like in a few words, and leaves other words as they are", () => {
    const wishes = (...services: string[]) => wishWords(person({ answers: [said(1, { services })] }));
    expect(wishes("Order ahead for collection", "Order at the table", "Table bookings (Dan Pro)")).toBe("Order ahead, at the table, bookings");
    expect(wishes("A robot", "Not sure yet")).toBe("A robot, not sure yet");
    expect(wishes()).toBe("");
  });
});

describe("the list's address", () => {
  const at = (address: string) => parsePeopleView(new URL(address, "https://admin.example").searchParams);

  it("holds the tab, the filters and the order, and nothing it does not know", () => {
    for (const address of ["/people", "/people?tab=waiting", "/people?tab=invited&kind=food-shop&like=at-the-table", "/people?tab=joined&dir=asc", "/people?sort=name", "/people?sort=since&dir=asc"]) {
      expect(peoplePath(at(address))).toBe(address);
    }
    expect(peoplePath(at("/people?tab=mei@lotus.example&kind=Lotus&like=x&sort=next&dir=up"))).toBe("/people");
    expect([...SHOP_KINDS, ...WISHES].every(({ value }) => /^[a-z-]+$/.test(value))).toBe(true);
  });

  it("starts each tab in its own order, and keeps one that Dan chose", () => {
    const waiting = at("/people?tab=waiting&kind=stall");
    expect(peoplePath(onPeopleTab(waiting, "joined"))).toBe("/people?tab=joined&kind=stall");
    expect(onPeopleTab(waiting, "joined")).toMatchObject({ sort: "since", dir: "desc" });
    expect(peoplePath(onPeopleTab(at("/people?tab=waiting&sort=name&dir=desc"), "all"))).toBe("/people?sort=name&dir=desc");
  });

  it("names every order once, the one it is in now too", () => {
    const names = (address: string) => peopleOrders(at(address)).map((order) => order.label);
    expect(names("/people")).toEqual(["Waiting longest", "Newest first", "Oldest first", "Name, A to Z"]);
    expect(names("/people?tab=waiting")).toEqual(["Waiting longest", "Newest first", "Name, A to Z"]);
    expect(names("/people?tab=invited")).toEqual(["Ended invites first", "Newest first", "Name, A to Z"]);
    expect(names("/people?tab=joined&sort=name&dir=desc")).toEqual(["Newest first", "Oldest first", "Name, A to Z", "Name, Z to A"]);
  });
});

describe("the list", () => {
  const waitlist = [
    person({ email: "removed@x.example", askedAt: daysAgo(90), invitedAt: daysAgo(80), shopRemoved: true }),
    person({ email: "new@x.example", askedAt: daysAgo(1), answers: [said(1, { shopName: "Bubble Stall", shopType: "Stall", pos: "Square", services: ["Order at the table"], message: "Hello there. We are open at the market on Saturday and Sunday, from ten until four." })] }),
    person({ email: "again@x.example", askedAt: daysAgo(40), invitedAt: daysAgo(30), askedAgainAt: daysAgo(2) }),
    person({ email: "old@x.example", askedAt: daysAgo(9) }),
    person({ email: "invited@x.example", invitedAt: daysAgo(3) }),
    person({ email: "ended@x.example", invitedAt: daysAgo(20) }),
    person({ email: "joined@x.example", invitedAt: daysAgo(20), shopId: "s1" }),
  ];
  const shops = [shop({ ownerEmail: "joined@x.example", name: "Ada's" }), shop({ id: "s2", name: "Zen", ownerEmail: "owner@x.example", createdAt: daysAgo(5) })];
  const short = (emails: string[]) => emails.map((email) => email.split("@")[0]);

  it("has the longest wait first, then ended invites, then the newest shop", () => {
    expect(short(listed("/people", waitlist, shops))).toEqual(["old", "again", "new", "ended", "invited", "owner", "joined", "removed"]);
    expect(short(listed("/people?tab=waiting", waitlist, shops))).toEqual(["old", "again", "new"]);
    expect(short(listed("/people?tab=invited", waitlist, shops))).toEqual(["ended", "invited"]);
    expect(short(listed("/people?tab=joined", waitlist, shops))).toEqual(["owner", "joined"]);
  });

  it("can go by what happened last, and by name", () => {
    expect(short(listed("/people?sort=since", waitlist, shops))).toEqual(["new", "again", "invited", "owner", "old", "joined", "ended", "removed"]);
    expect(short(listed("/people?tab=joined&sort=name", waitlist, shops))).toEqual(["joined", "owner"]);
  });

  it("is filtered by what they answered. Somebody who said nothing fits no filter", () => {
    expect(short(listed("/people?kind=stall", waitlist, shops))).toEqual(["new"]);
    expect(short(listed("/people?like=at-the-table", waitlist, shops))).toEqual(["new"]);
    expect(listed("/people?kind=bakery", waitlist, shops)).toEqual([]);
  });

  it("finds somebody by their email, their shop and any words they wrote, and says which it was", () => {
    const found = (typed: string) => peopleRows(peopleOf(waitlist, shops), parsePeopleView(new URLSearchParams()), typed, NOW).map(({ person: { email }, because }) => [email.split("@")[0], because]);
    expect(found("bubble")).toEqual([["new", null]]);
    expect(found("NEW@")).toEqual([["new", { text: "new@x.example", isTheirs: false }]]);
    expect(found("lotus-house")).toEqual([
      ["owner", { text: "lotus-house", isTheirs: false }],
      ["joined", { text: "lotus-house", isTheirs: false }],
    ]);
    expect(found("bubble saturday")).toEqual([["new", { text: "…We are open at the market on Saturday and Sunday, from ten until four.", isTheirs: true }]]);
    // The kind of shop is always in the row.
    expect(found("stall")).toEqual([["new", null]]);
    expect(found("square stall")).toEqual([["new", { text: "Square", isTheirs: true }]]);
    expect(found("nobody")).toEqual([]);
  });

  it("cuts a long message between two words, or in Chinese between two letters", () => {
    const [before, after] = ["我們在街市賣點心和奶茶".repeat(9), "想知道可以怎樣付款".repeat(9)];
    const cut = (message: string, typed: string) => peopleRows(peopleOf([person({ answers: [said(1, { message })] })], []), parsePeopleView(new URLSearchParams()), typed, NOW)[0].because?.text;
    expect(cut(`${before}收據${after}`, "收據")).toBe(`…${before.slice(-36)}收據${after.slice(0, 36)}…`);
    expect(cut(`${"one two three four ".repeat(9)}receipts${" five six seven".repeat(9)}`, "Receipt")).toBe("…two three four one two three four receipts five six seven five six seven…");
    expect(cut("Can it print receipts?", "receipt")).toBe("Can it print receipts?");
  });
});
