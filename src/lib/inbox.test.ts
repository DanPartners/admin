import { describe, expect, it } from "vitest";
import { isSubject } from "./ai/subject";
import type { DomainRequest, WaitingAnswers, WaitingEntry } from "./api";
import {
  afterSettling,
  badgeText,
  becameWords,
  countsOf,
  domainItems,
  groupsOn,
  groupsWith,
  inboxPath,
  isOnTab,
  itemAbout,
  itemMark,
  itemSince,
  itemsOf,
  itemSubject,
  itemTag,
  itemTitle,
  itemTop,
  itemWords,
  longestOf,
  longestWait,
  mailLink,
  parseInboxView,
  personItem,
  personWay,
  recordCauses,
  recordForOwner,
  staysAfter,
  stepFrom,
  sumWords,
  theirGroups,
  waitingGroups,
  waitingNumber,
  type InboxGroup,
} from "./inbox";
import { personCode } from "./person";

const NOW = Date.parse("2026-12-24T12:00:00Z");
const daysAgo = (days: number) => new Date(NOW - days * 86_400_000).toISOString();
const said = (days: number, more: Partial<WaitingAnswers> = {}): WaitingAnswers => ({ at: daysAgo(days), shopType: "", shopName: "", pos: "", services: [], heardFrom: "", message: "", ...more });
const person = (email: string, days: number, more: Partial<WaitingEntry> = {}): WaitingEntry => ({
  email,
  askedAt: daysAgo(days),
  lastSentAt: daysAgo(days),
  invitedAt: null,
  askedAgainAt: null,
  shopId: null,
  shopRemoved: false,
  answers: [],
  ...more,
});
const domain = (name: string, status: DomainRequest["status"], more: Partial<DomainRequest> = {}): DomainRequest => ({
  shop: "s1",
  shopName: "Lotus House",
  addressName: "lotus-house",
  plan: "pro",
  domain: name,
  status,
  recordType: "CNAME",
  recordName: "order",
  recordValue: "x.vercel-dns-017.com",
  provider: null,
  nameserver: null,
  found: null,
  foundValue: null,
  checkedAt: daysAgo(0),
  requestedAt: daysAgo(2),
  reason: null,
  removedAt: null,
  ...more,
});

const WAITLIST = [
  person("new@shop.example", 1, { answers: [said(1, { shopName: "New Shop", shopType: "Takeaway", message: "Hello." })] }),
  person("old@shop.example", 12),
  person("again@shop.example", 40, { invitedAt: daysAgo(30), askedAgainAt: daysAgo(5), lastSentAt: daysAgo(5) }),
  person("invited@shop.example", 9, { invitedAt: daysAgo(8) }),
  person("ended@shop.example", 30, { invitedAt: daysAgo(20) }),
  person("joined@shop.example", 20, { invitedAt: daysAgo(19), shopId: "s1" }),
  person("gone@shop.example", 90, { invitedAt: daysAgo(80), shopRemoved: true }),
];
const DOMAINS = [
  domain("late.example", "ready", { requestedAt: daysAgo(1) }),
  domain("first.example", "ready", { requestedAt: daysAgo(4) }),
  domain("basic.example", "ready", { plan: "basic" }),
  domain("out.example", "removed", { removedAt: daysAgo(3) }),
  domain("wait.example", "waiting", { found: "no_record" }),
  domain("no.example", "refused", { reason: "It is not theirs." }),
];
const LISTS = { waitlist: WAITLIST, domains: DOMAINS };
const names = (groups: InboxGroup[]) => groups.map((group) => [group.name, group.items.map(itemTitle)]);

describe("what waits for Dan", () => {
  it("is in the order to do it: domains of waiting shops, people by the longest wait, then what can go", () => {
    expect(names(waitingGroups(LISTS))).toEqual([
      ["Ready to connect", ["first.example", "late.example"]],
      ["Asked to join", ["old@shop.example", "again@shop.example", "New Shop"]],
      ["To take out of Vercel", ["out.example"]],
    ]);
  });

  it("counts nobody who has an invite or a shop, and no domain Dan cannot settle", () => {
    expect(waitingNumber(LISTS)).toBe(6);
    expect(countsOf(itemsOf(waitingGroups(LISTS)))).toEqual({ all: 6, requests: 3, domains: 3 });
  });

  it("has no number until both lists are read: one that is too small would be believed", () => {
    expect(waitingNumber({ waitlist: WAITLIST, domains: null })).toBeNull();
    expect(waitingNumber({ waitlist: null, domains: DOMAINS })).toBeNull();
    expect(waitingNumber({ waitlist: [], domains: [] })).toBe(0);
  });

  it("says the longest that somebody has waited, and never a domain", () => {
    expect(longestWait(itemsOf(waitingGroups(LISTS)), NOW)).toBe("12 days");
    expect(longestWait(itemsOf(waitingGroups({ waitlist: [], domains: DOMAINS })), NOW)).toBeNull();
  });

  it("is summed up in a line", () => {
    const sum = (waitlist: WaitingEntry[], domains: DomainRequest[]) => sumWords(itemsOf(waitingGroups({ waitlist, domains })), "waiting", NOW);
    expect(sum(WAITLIST, DOMAINS)).toBe("6 waiting, the longest for 12 days");
    expect(sum([WAITLIST[0]], [])).toBe("1 waiting, for 1 day");
    expect(sum([], DOMAINS)).toBe("3 waiting");
    expect(sum([], [])).toBe("");
    const theirs = itemsOf(theirGroups(LISTS, NOW));
    expect([sumWords(theirs, "theirs", NOW), sumWords(theirs.slice(0, 1), "theirs", NOW)]).toEqual(["5 wait for somebody else", "1 waits for somebody else"]);
  });
});

describe("what waits for somebody else", () => {
  it("starts with the invites that have ended, and says why a ready domain is there", () => {
    expect(names(theirGroups(LISTS, NOW))).toEqual([
      ["Invite ended", ["ended@shop.example"]],
      ["Invited", ["invited@shop.example"]],
      ["Ready, but on Dan Basic", ["basic.example"]],
      ["Waiting for its record", ["wait.example"]],
      ["Refused", ["no.example"]],
    ]);
  });

  it("shares nothing with what waits for Dan", () => {
    const codes = (groups: InboxGroup[]) => itemsOf(groups).map((item) => item.code);
    const mine = codes(waitingGroups(LISTS));
    expect(codes(theirGroups(LISTS, NOW)).filter((code) => mine.includes(code))).toEqual([]);
  });
});

describe("one tab of it", () => {
  it("has only its own kind, and no empty groups", () => {
    const groups = waitingGroups(LISTS);
    expect(groupsOn("all", groups)).toBe(groups);
    expect(groupsOn("requests", groups).map((group) => group.name)).toEqual(["Asked to join"]);
    expect(groupsOn("domains", groups).map((group) => group.name)).toEqual(["Ready to connect", "To take out of Vercel"]);
  });

  it("knows whether an item is on it", () => {
    const [somebody, theirDomain] = [personItem(WAITLIST[0]), itemsOf(waitingGroups(LISTS)).find((item) => item.kind === "domain")!];
    expect([isOnTab("all", somebody), isOnTab("requests", somebody), isOnTab("domains", somebody)]).toEqual([true, true, false]);
    expect([isOnTab("all", theirDomain), isOnTab("requests", theirDomain), isOnTab("domains", theirDomain)]).toEqual([true, false, true]);
  });

  it("loses what was settled just now, and a group with its last item", () => {
    const groups = waitingGroups(LISTS);
    const left = groupsWith(groups, (item) => itemTitle(item) !== "out.example" && itemTitle(item) !== "New Shop");
    expect(left.map((group) => [group.name, group.items.length])).toEqual([
      ["Ready to connect", 2],
      ["Asked to join", 2],
    ]);
  });
});

describe("a row", () => {
  const items = itemsOf(waitingGroups(LISTS));
  const row = (title: string) => items.find((item) => itemTitle(item) === title)!;
  const longest = longestOf(items);

  it("says whose it is, its state and since when", () => {
    expect([itemTag(row("New Shop")), itemAbout(row("New Shop")), itemMark(row("New Shop"), longest, NOW), itemSince(row("New Shop"), NOW), itemWords(row("New Shop"))]).toEqual(["Join request", "Takeaway", null, "1 day ago", "Hello."]);
    expect([itemMark(row("old@shop.example"), longest, NOW)?.text, itemWords(row("old@shop.example"))]).toEqual(["Waiting longest", "They left only an email."]);
    expect([itemMark(row("again@shop.example"), longest, NOW)?.text, itemSince(row("again@shop.example"), NOW)]).toEqual(["Asked again", "5 days ago"]);
    expect([itemTag(row("first.example")), itemAbout(row("first.example")), itemMark(row("first.example"), longest, NOW), itemSince(row("first.example"), NOW)]).toEqual(["Domain", "Lotus House", { text: "Ready", tone: "ok" }, "added 20 Dec"]);
    expect([itemMark(row("out.example"), longest, NOW)?.text, itemSince(row("out.example"), NOW)]).toEqual(["Removed", "3 days ago"]);
  });

  it("says when an invite ends or ended, without a word of it that the group has said", () => {
    expect(itemMark(personItem(WAITLIST[3]), null, NOW)).toEqual({ text: "Ends in 6 days", tone: "none" });
    expect(itemMark(personItem(WAITLIST[4]), null, NOW)).toEqual({ text: "Ended 18 Dec", tone: "warn" });
  });

  it("does not say who waits longest when nobody else waits", () => {
    expect(longestOf(itemsOf(waitingGroups({ waitlist: [WAITLIST[0]], domains: DOMAINS })))).toBeNull();
  });

  it("falls back on their till and what they would like when there is no message", () => {
    const [item] = itemsOf(waitingGroups({ waitlist: [person("a@shop.example", 1, { answers: [said(1, { pos: "Square", services: ["Order at the table", "Kitchen printing"] })] })], domains: [] }));
    expect(itemWords(item)).toBe("Square. Order at the table, Kitchen printing");
  });

  it("says what to do about an invite that has ended, and never says an email twice", () => {
    const words = (entry: WaitingEntry) => itemWords(personItem(entry), NOW);
    expect(words(person("ended@shop.example", 30, { invitedAt: daysAgo(20), answers: [said(30, { message: "Hello." })] }))).toBe("Send it again, or take them off the list.");
    expect(words(person("named@shop.example", 1, { answers: [said(1, { shopName: "Named" })] }))).toBe("named@shop.example");
    expect(words(person("typed@shop.example", 1, { answers: [said(1, { shopType: "Takeaway" })] }))).toBe("They wrote no message.");
  });

  it("does not say of somebody whom Dan invited that they asked", () => {
    const item = personItem(person("friend@shop.example", 4, { invitedAt: daysAgo(4), lastSentAt: null }));
    expect([itemTag(item), itemAbout(item), itemWords(item, NOW), itemTop(item, NOW)]).toEqual(["Invited by Dan", "", "They have not sent the form.", "invited 20 Dec, 12:00"]);
  });

  it("says no more than is known of somebody from before the form's time was kept", () => {
    const item = personItem(person("early@shop.example", 40, { invitedAt: daysAgo(4), lastSentAt: null }));
    expect([itemTag(item), itemWords(item, NOW)]).toEqual(["On the list", "Nothing from them is kept."]);
  });

  it("warns to leave a removed domain in Vercel when a shop has added it again", () => {
    const removed = domain("x.example", "removed", { removedAt: daysAgo(1), checkedAt: null });
    const words = (...others: DomainRequest[]) => itemWords(itemsOf(waitingGroups({ waitlist: [], domains: [removed, ...others] })).at(-1)!);
    expect(words()).toBe("Take it out of Vercel, then mark it done.");
    expect(words(domain("x.example", "waiting"))).toBe("Its owner has added it again: leave it in Vercel.");
    expect(words(domain("x.example", "ready", { shop: "s2", shopName: "Kam Fung" }))).toBe("Kam Fung has added it: leave it in Vercel.");
    // One that was refused, or another domain, is no reason to leave it there.
    expect(words(domain("x.example", "refused"), domain("y.example", "ready"))).toBe("Take it out of Vercel, then mark it done.");
    // The two are not the same item.
    const both = { waitlist: [], domains: [removed, domain("x.example", "waiting")] };
    expect(itemsOf(theirGroups(both, NOW))[0].code).not.toBe(itemsOf(waitingGroups(both))[0].code);
  });

  it("does not say that a domain is in Vercel which was never connected", () => {
    const [item] = itemsOf(waitingGroups({ waitlist: [], domains: [domain("x.example", "removed", { removedAt: daysAgo(1), checkedAt: daysAgo(1) })] }));
    expect(itemWords(item)).toBe("If you had added it in Vercel, take it out there. Then mark it done.");
  });
});

describe("what left the list by itself", () => {
  const items = itemsOf(waitingGroups(LISTS));
  const row = (title: string) => items.find((item) => itemTitle(item) === title)!;

  it("is told as it is, and is only done when it is", () => {
    const words = (title: string, ...domains: DomainRequest[]) => becameWords(row(title), { waitlist: WAITLIST, domains });
    expect(words("first.example")).toBe("Already done: first.example.");
    expect(words("first.example", domain("first.example", "refused"))).toBe("Already done: first.example.");
    expect(words("first.example", domain("first.example", "waiting"))).toBe("first.example waits for its record again.");
    expect(words("first.example", domain("first.example", "ready", { plan: "basic" }))).toBe("first.example cannot be connected now: Lotus House is on Dan Basic.");
    expect(words("first.example", domain("first.example", "removed"))).toBe("The owner of first.example has removed it.");
    // It is on the list of another shop, which says nothing about this one.
    expect(words("first.example", domain("first.example", "waiting", { shop: "s2" }))).toBe("Already done: first.example.");
    expect(words("out.example")).toBe("Already done: out.example.");
  });

  it("names somebody who has made a shop meanwhile", () => {
    const now = (more: Partial<WaitingEntry>) => becameWords(row("old@shop.example"), { waitlist: [person("old@shop.example", 12, more)], domains: [] });
    expect(now({ invitedAt: daysAgo(0) })).toBe("Already done: old@shop.example.");
    expect(now({ invitedAt: daysAgo(1), shopId: "s9" })).toBe("old@shop.example has a shop now.");
  });
});

describe("an open item", () => {
  const item = (title: string) => itemsOf([...waitingGroups(LISTS), ...theirGroups(LISTS, NOW)]).find((one) => itemTitle(one) === title)!;

  it("says beside its tag when it came", () => {
    expect(["New Shop", "again@shop.example", "ended@shop.example", "first.example", "out.example"].map((title) => itemTop(item(title), NOW))).toEqual([
      "Takeaway · asked 23 Dec, 12:00",
      "asked again 19 Dec, 12:00",
      "invited 4 Dec, 12:00",
      "added 20 Dec",
      "3 days ago",
    ]);
  });

  it("tells the way so far in the order of its days", () => {
    const way = (entry: WaitingEntry) => personWay(entry, NOW).map((step) => (step.isAhead ? `(${step.text})` : step.text));
    expect(way(person("a@shop.example", 1))).toEqual(["Asked"]);
    expect(way(person("a@shop.example", 9, { invitedAt: daysAgo(8) }))).toEqual(["Asked", "Invited", "(The invite ends)"]);
    expect(way(person("a@shop.example", 30, { invitedAt: daysAgo(20) }))).toEqual(["Asked", "Invited", "The invite ended"]);
    expect(way(person("a@shop.example", 40, { invitedAt: daysAgo(30), askedAgainAt: daysAgo(5) }))).toEqual(["Asked", "Invited", "The invite ended", "Asked again"]);
    expect(way(person("a@shop.example", 9, { invitedAt: daysAgo(8), askedAgainAt: daysAgo(1) }))).toEqual(["Asked", "Invited", "Asked again", "(The invite ends)"]);
    expect(way(person("a@shop.example", 20, { invitedAt: daysAgo(19), shopId: "s1" }))).toEqual(["Asked", "Invited", "Has a shop"]);
    expect(way(person("a@shop.example", 90, { invitedAt: daysAgo(80), shopRemoved: true, askedAgainAt: daysAgo(2) }))).toEqual(["Asked", "Invited", "Had a shop, removed", "Asked again"]);
  });

  it("does not make up that somebody asked", () => {
    const way = (more: Partial<WaitingEntry>) => personWay(person("a@shop.example", 4, { invitedAt: daysAgo(4), lastSentAt: null, ...more }), NOW).map((step) => step.text);
    expect(way({})).toEqual(["Invited by Dan", "The invite ends"]);
    // From before the form's time was kept.
    expect(way({ askedAt: daysAgo(9) })).toEqual(["On the list since", "Invited", "The invite ends"]);
  });

  it("makes a mail link that only names an address", () => {
    expect(mailLink("mei+dan@lotus.example")).toBe("mailto:mei%2Bdan@lotus.example");
    expect(mailLink("x@y.example?subject=Hi&body=There,z@y.example")).toBe("mailto:x@y.example%3Fsubject%3DHi%26body%3DThere%2Cz%40y.example");
  });

  it("puts a domain's record in a message for its owner", () => {
    expect(recordForOwner(domain("order.lotus.example", "waiting", { provider: "Cloudflare" }))).toBe(
      [
        "To connect order.lotus.example to your shop, add this record at Cloudflare:",
        "",
        "Type: CNAME",
        "Name: order",
        "Value: x.vercel-dns-017.com",
        "",
        "If your DNS company asks for the full name, use order.lotus.example.",
        "Remove any other A, AAAA or CNAME record with the same name.",
        "In Cloudflare, set Proxy status to DNS only (grey cloud).",
      ].join("\n"),
    );
    const root = recordForOwner(domain("lotus.example", "waiting", { recordType: "A", recordName: "@", recordValue: "76.76.21.21" }));
    expect(root).toContain("add this record where your domain's DNS is managed:");
    expect(root).toContain("If your DNS company does not take @, leave the name empty.");
  });

  it("names the usual causes, and Cloudflare's only where Cloudflare can be it", () => {
    const causes = (more: Partial<DomainRequest>) => recordCauses(domain("order.lotus.example", "waiting", more));
    expect(causes({})).toHaveLength(3);
    expect(causes({ provider: "Cloudflare" })).toHaveLength(3);
    expect(causes({ provider: "GoDaddy" })).toHaveLength(2);
    expect(causes({ recordName: "@" })[0]).toContain("left empty");
  });
});

describe("what Ask AI is told is open", () => {
  it("is a person's code or a domain with its shop, and the name is for the screen", () => {
    expect(itemSubject(personItem(person("Someone@Shop.example", 1)))).toEqual({ kind: "person", id: personCode("someone@shop.example"), name: "Someone@Shop.example" });
    const [item] = domainItems([domain("order.lotus.example", "waiting")]);
    expect(itemSubject(item)).toEqual({ kind: "domain", id: `${item.request.shop}/order.lotus.example`, name: "order.lotus.example" });
    expect(isSubject(itemSubject(item))).toBe(true);
  });
});

describe("its address", () => {
  const at = (address: string) => parseInboxView(new URL(address, "https://admin.example").searchParams);

  it("holds the tab, what is shown and the open item, and never an email", () => {
    const open = personCode("mei@lotus.example");
    expect(inboxPath()).toBe("/inbox");
    expect(inboxPath({ tab: "domains" })).toBe("/inbox?tab=domains");
    expect(inboxPath({ tab: "requests", show: "theirs", open })).toBe(`/inbox?tab=requests&show=theirs&open=${open}`);
    expect(at(inboxPath({ tab: "requests", show: "theirs", open }))).toEqual({ tab: "requests", show: "theirs", open });
  });

  it("takes nothing it does not know", () => {
    expect(at("/inbox?tab=people&show=settled&open=mei@lotus.example")).toEqual({ tab: "all", show: "waiting", open: null });
  });
});

describe("going on to the next", () => {
  const items = itemsOf(waitingGroups(LISTS));

  it("steps through the list and stops at its ends", () => {
    expect(stepFrom(items, items[0].code, 1)).toBe(items[1]);
    expect(stepFrom(items, items[1].code, -1)).toBe(items[0]);
    expect(stepFrom(items, items[0].code, -1)).toBeNull();
    expect(stepFrom(items, "gone", 1)).toBeNull();
  });

  it("opens the next one after an action, and the one before after the last", () => {
    expect(afterSettling(items, items[2].code)).toBe(items[3]);
    expect(afterSettling(items, items.at(-1)!.code)).toBe(items.at(-2));
    expect(afterSettling([items[0]], items[0].code)).toBeNull();
  });

  it("passes over what has gone meanwhile", () => {
    const [first, second, third, fourth] = items;
    expect(afterSettling(items, second.code, [first, fourth])).toBe(fourth);
    expect(afterSettling([first, second, third], third.code, [first])).toBe(first);
    expect(afterSettling(items, first.code, [])).toBeNull();
  });

  it("stays with what is still somebody else's turn", () => {
    expect([staysAfter("theirs", "invite"), staysAfter("theirs", "refuse-domain")]).toEqual([true, true]);
    expect([staysAfter("theirs", "take-off"), staysAfter("theirs", "connect-domain"), staysAfter("waiting", "invite")]).toEqual([false, false, false]);
  });

  it("fits a small badge", () => {
    expect([badgeText(7), badgeText(99), badgeText(100)]).toEqual(["7", "99", "99+"]);
  });
});
