import { describe, expect, it } from "vitest";
import {
  ACTION_WORDS,
  actionWords,
  ago,
  basisPoints,
  clock,
  counted,
  countsAsReal,
  dayOrClock,
  dealText,
  detailWords,
  dnsCompany,
  domainFoundWords,
  domainStatusWords,
  emailDeliveryWords,
  lasting,
  listed,
  londonDay,
  money,
  neededWords,
  openOrdersWords,
  newDemoInput,
  newTestShopInput,
  orderLabel,
  pence,
  refuseReason,
  removeConfirmed,
  shortDay,
  when,
} from "./format";
import type { Shop } from "./api";
import { AdminError, unwrap } from "./api";

describe("the admin's words and numbers", () => {
  it("shows an order's number with at least four digits, as the shop sees it (DAN-149)", () => {
    expect(orderLabel(1)).toBe("#0001");
    expect(orderLabel(9999)).toBe("#9999");
    expect(orderLabel(10000)).toBe("#10000");
  });

  it("reads a percent and an amount as Dan types them, and refuses anything else", () => {
    expect(basisPoints("0.5")).toBe(50);
    expect(basisPoints("3%")).toBe(300);
    expect(basisPoints("2.25")).toBe(225);
    for (const bad of ["0.555", "21", "-1", "", "abc"]) expect(basisPoints(bad)).toBeNull();
    expect(pence("0.10")).toBe(10);
    expect(pence("£1")).toBe(100);
    expect(pence("51")).toBeNull();
  });

  it("says a deal plainly", () => {
    expect(dealText({ percentBp: 50, fixedPence: 10, capPence: 100, freeCardOrders: 0, offerOrdersPerMonth: 100, offerMonths: 6 })).toBe(
      "0.5% + 10p on each order paid online, at most £1.00; 100 free orders a month for 6 months",
    );
    expect(dealText({ percentBp: 300, fixedPence: 0, capPence: 100, freeCardOrders: 100, offerOrdersPerMonth: 0, offerMonths: 0 })).toBe("3% on each order paid online, at most £1.00; first 100 orders free");
    expect(dealText({ percentBp: 50, fixedPence: 10, capPence: 0, freeCardOrders: 0, offerOrdersPerMonth: 100, offerMonths: 6 })).toBe("No fee on any order");
    expect(dealText({ percentBp: 0, fixedPence: 0, capPence: 100, freeCardOrders: 0, offerOrdersPerMonth: 0, offerMonths: 0 })).toBe("No fee on any order");
    expect(dealText({ percentBp: 0, fixedPence: 10, capPence: 100, freeCardOrders: 0, offerOrdersPerMonth: 0, offerMonths: 0 })).toBe("0% + 10p on each order paid online, at most £1.00");
    expect(dealText(null)).toBe("-");
    expect(money(5)).toBe("5p");
    expect(money(990)).toBe("£9.90");
    expect(money(266161)).toBe("£2,661.61");
  });

  it("says how long ago", () => {
    const now = Date.parse("2026-11-27T12:00:00Z");
    expect(ago(null, now)).toBe("never");
    expect(ago("2026-11-27T11:59:40Z", now)).toBe("just now");
    expect(ago("2026-11-27T11:55:00Z", now)).toBe("5 min ago");
    expect(ago("2026-11-27T10:59:00Z", now)).toBe("1 hour ago");
    expect(ago("2026-11-25T12:00:00Z", now)).toBe("2 days ago");
    // A clock that is a little behind the cloud's.
    expect(ago("2026-11-27T12:00:30Z", now)).toBe("just now");
    expect(lasting("2026-11-26T11:59:00Z", now)).toBe("1 day");
  });

  it("says times and days as they are in London, wherever Dan is", () => {
    const now = Date.parse("2026-07-03T23:30:00Z");
    // Half past midnight on the 4th there.
    expect([londonDay(now), clock(now), when(now)]).toEqual(["2026-07-04", "00:30", "4 Jul 2026, 00:30"]);
    expect(dayOrClock("2026-07-03T23:10:00Z", now)).toBe("00:10");
    expect(dayOrClock("2026-07-03T22:50:00Z", now)).toBe("3 Jul");
    expect(shortDay("2025-12-31T12:00:00Z", now)).toBe("31 Dec 2025");
    expect([when(null), shortDay("nothing"), clock(undefined)]).toEqual(["-", "-", "-"]);
  });

  it("counts and lists in words", () => {
    expect([counted(1, "shop"), counted(1204, "order"), counted(0, "person", "people")]).toEqual(["1 shop", "1,204 orders", "0 people"]);
    expect([listed([]), listed(["a"]), listed(["a", "b", "c"]), listed(["a", "b", "c", "d"], 2)]).toEqual(["", "a", "a, b and c", "a, b and 2 more"]);
  });

  it("still reads older activity entries in words", () => {
    // The shop server went in DAN-94; the cloud's log keeps what was done with it.
    expect(ACTION_WORDS.activated_shop_server).toBe("Switched the shop server on");
    expect(ACTION_WORDS.deactivated_shop_server).toBe("Withdrew the shop server");
    expect(ACTION_WORDS.rotated_key).toBe("Issued a new key");
    expect(ACTION_WORDS.made_test_shop).toBe("Made a test shop");
    expect(ACTION_WORDS.removed_shop).toBe("Removed a shop for good");
  });

  it("has words for every action, also for one it does not know yet", () => {
    expect(actionWords("menu_names_draft")).toBe("Saved a draft of translated names");
    expect(actionWords("removed_from_waitlist")).toBe("Took somebody off the waiting list");
    expect(actionWords("sent_a_postcard")).toBe("Sent a postcard");
  });

  it("puts the cloud's shorthand on a line of the log into words, and leaves every other note as it is", () => {
    const said = (action: string, detail: string) => detailWords({ action, detail });
    expect(said("set_plan", "pro")).toBe("Dan Pro");
    expect(said("set_plan", "basic")).toBe("Dan Basic");
    expect(said("set_deal", "50bp + 10p, cap 100p, 0 free, offer 100 a month for 6 months")).toBe("0.5% + 10p on each order paid online, at most £1.00; 100 free orders a month for 6 months");
    expect(said("made_test_shop", "Test Café at test-cafe, from mill-lane, basic")).toBe("Test Café at test-cafe, from mill-lane, Dan Basic");
    expect(said("demo_subdomain", "https://pearl-party.dan.partners on")).toBe("pearl-party.dan.partners on");
    expect(said("menu_draft", "Saved a menu draft with 42 items (3 still need a price, 2 to check). Nothing was published.")).toBe("42 items, 3 still need a price, 2 to check");
    expect(said("menu_draft", "Saved a menu draft with 1 items (0 still need a price, 0 to check). Nothing was published.")).toBe("1 item, 0 still need a price, 0 to check");
    expect(said("menu_names_draft", "Saved 12 ja names as drafts (3 the owner typed were kept, 1 not on the menu). Nothing was published.")).toBe(
      "12 names in Japanese, 3 the owner typed were kept, 1 not on the menu",
    );
    expect(said("menu_names_draft", "Saved 1 cy names as drafts (0 the owner typed were kept, 0 not on the menu). Nothing was published.")).toBe(
      "1 name in cy, 0 the owner typed were kept, 0 not on the menu",
    );
    expect(said("signed_out_everywhere", "1 sign-ins ended")).toBe("1 sign-in ended");
    expect(said("signed_out_everywhere", "11 sign-ins ended")).toBe("11 sign-ins ended");
    expect(said("refused_domain", "shop.example: The name has a typing mistake.")).toBe("shop.example: The name has a typing mistake.");
    expect(said("removed_shop", "Old Mill at old-mill")).toBe("Old Mill at old-mill");
  });

  it("says for which days a file of orders was made (DAN-318)", () => {
    expect(ACTION_WORDS.made_orders_file).toBe("Made a file of the shop's orders");
    const said = (detail: string) => detailWords({ action: "made_orders_file", detail });
    expect(said("2025-12-01 to 2026-12-26")).toBe("1 Dec 2025 to 26 Dec 2026");
    expect(said("2026-12-26 to 2026-12-26")).toBe("26 Dec 2026");
    expect(said("the whole year")).toBe("the whole year");
  });

  it("says why a shop's records are still needed, and leaves out a reason it does not know (DAN-318)", () => {
    expect(neededWords(["orders_kept"])).toBe("It has an order of the last 7 years that was paid or accepted.");
    expect(neededWords(["orders_kept", "refund_open", "payment_open", "order_open"])).toBe(
      "It has an order of the last 7 years that was paid or accepted, a refund that is not settled, a payment that is not settled and an order that is not finished.",
    );
    expect(neededWords(["order_open", "moon_phase"])).toBe("It has an order that is not finished.");
    expect([neededWords([]), neededWords(["moon_phase"])]).toEqual([null, null]);
  });

  it("keeps a note whose form it does not know", () => {
    for (const [action, detail] of [["set_plan", "gold"], ["set_deal", "50bp"], ["menu_draft", "42 items"], ["menu_names_draft", ""]]) expect(detailWords({ action, detail })).toBe(detail);
  });

  it("names the demo shop actions and plan changes in the activity log", () => {
    expect(ACTION_WORDS.created_demo).toBe("Made a demo shop");
    expect(ACTION_WORDS.removed_demo).toBe("Removed a demo shop");
    expect(ACTION_WORDS.demo_subdomain).toBe("Switched a demo's own address");
    expect(ACTION_WORDS.set_plan).toBe("Changed the plan");
  });

  it("makes a new demo shop ready to send only with an address name, a name and a demo to copy", () => {
    expect(newDemoInput({ addressName: "  Lotus ", name: " Lotus Kitchen ", nameZh: " 蓮花小廚 ", from: "demo" })).toEqual({ addressName: "lotus", name: "Lotus Kitchen", nameZh: "蓮花小廚", from: "demo" });
    expect(newDemoInput({ addressName: "lotus", name: "Lotus Kitchen", nameZh: "", from: "demo" })?.nameZh).toBe("");
    expect(newDemoInput({ addressName: " ", name: "Lotus Kitchen", nameZh: "", from: "demo" })).toBeNull();
    expect(newDemoInput({ addressName: "lotus", name: "", nameZh: "", from: "demo" })).toBeNull();
    expect(newDemoInput({ addressName: "lotus", name: "Lotus Kitchen", nameZh: "", from: "" })).toBeNull();
  });

  it("makes a new test shop ready to send only with an address name, a name, a demo, a plan and the owner's email (DAN-160)", () => {
    const form = { addressName: " Test-Cafe ", name: " Test Cafe ", nameZh: "", from: "mill-lane", plan: "BASIC" as const, ownerEmail: " Mock+Test-Cafe@dan.partners " };
    expect(newTestShopInput(form)).toEqual({ addressName: "test-cafe", name: "Test Cafe", nameZh: "", from: "mill-lane", plan: "BASIC", ownerEmail: "mock+test-cafe@dan.partners" });
    expect(newTestShopInput({ ...form, plan: "PRO" })?.plan).toBe("PRO");
    expect(newTestShopInput({ ...form, ownerEmail: "mock" })).toBeNull();
    expect(newTestShopInput({ ...form, ownerEmail: " " })).toBeNull();
    expect(newTestShopInput({ ...form, addressName: "" })).toBeNull();
    expect(newTestShopInput({ ...form, name: " " })).toBeNull();
    expect(newTestShopInput({ ...form, from: "" })).toBeNull();
  });

  it("removes a shop for good only once its address name is typed, in any case (DAN-160)", () => {
    const shop = { id: "0123456789abcdef", addressName: "test-cafe" };
    expect(removeConfirmed(shop, "test-cafe")).toBe(true);
    expect(removeConfirmed(shop, " Test-Cafe ")).toBe(true);
    expect(removeConfirmed(shop, "test-caf")).toBe(false);
    expect(removeConfirmed(shop, "")).toBe(false);
    expect(removeConfirmed({ id: "0123456789abcdef", addressName: null }, "0123456789abcdef")).toBe(true);
  });

  it("counts a shop with the real ones unless it is a demo or a test shop (DAN-160)", () => {
    expect(countsAsReal({ status: "open" } as Shop)).toBe(true);
    expect(countsAsReal({ status: "closed", test: false } as Shop)).toBe(true);
    expect(countsAsReal({ status: "open", test: true } as Shop)).toBe(false);
    expect(countsAsReal({ status: "demo" } as Shop)).toBe(false);
  });

  it("says whether the cloud emailed a link, and stays quiet when it did not say", () => {
    expect(emailDeliveryWords({ status: "sent", message: null })).toEqual({ code: "sent", tone: "plain", text: "The cloud has emailed it." });
    expect(emailDeliveryWords({ status: "failed", message: "Resend refused it." }).text).toBe("The cloud could not email it. Resend refused it.");
    expect(emailDeliveryWords({ status: "failed", message: "Resend refused it." }).tone).toBe("bad");
    expect(emailDeliveryWords({ status: "not configured" }).text).toBe("Email sending is not set up on this cloud, so send the link yourself.");
    expect(emailDeliveryWords(null).code).toBe("unknown");
    expect(emailDeliveryWords({ status: "later" }).text).toBe("This cloud did not say whether it emailed the link.");
  });

  it("turns the cloud's refusals into errors with their code", () => {
    expect(() => unwrap({ errors: [{ message: "Sign in with Google first.", extensions: { code: "unauthorized" } }] })).toThrow(AdminError);
    try {
      unwrap({ errors: [{ message: "No.", extensions: { code: "admin_refused" } }] });
    } catch (error) {
      expect((error as AdminError).code).toBe("admin_refused");
    }
    expect(unwrap({ data: { ok: true } })).toEqual({ ok: true });
    expect(() => unwrap(null)).toThrow("could not read");
  });

  it("says what the DNS check found for an own domain (DAN-123)", () => {
    expect(domainStatusWords("ready")).toEqual({ text: "Ready to connect", tone: "ok" });
    expect(domainStatusWords("refused").tone).toBe("bad");

    const checked = "2026-12-04T10:00:00Z";
    expect(domainFoundWords({ found: null, foundValue: null, checkedAt: null })).toBe("Not checked yet.");
    expect(domainFoundWords({ found: null, foundValue: null, checkedAt: checked })).toBe("");
    expect(domainFoundWords({ found: "not_registered", foundValue: null, checkedAt: checked })).toBe("The domain is not registered.");
    expect(domainFoundWords({ found: "no_record", foundValue: null, checkedAt: checked })).toBe("No record yet.");
    expect(domainFoundWords({ found: "elsewhere", foundValue: "shops.wix.com", checkedAt: checked })).toBe("Points at shops.wix.com, not Dan.");
    expect(domainFoundWords({ found: "unreachable", foundValue: null, checkedAt: checked })).toContain("could not be asked");

    expect(dnsCompany({ provider: "Cloudflare", nameserver: "dina.ns.cloudflare.com" })).toBe("Cloudflare");
    expect(dnsCompany({ provider: null, nameserver: "ns1.example-dns.net" })).toBe("ns1.example-dns.net");
    expect(dnsCompany({ provider: null, nameserver: null })).toBe("Not known yet");

    expect(refuseReason("  Not this shop's domain. ")).toBe("Not this shop's domain.");
    expect(refuseReason("   ")).toBeNull();
    expect(refuseReason("x".repeat(301))).toBeNull();
    expect(ACTION_WORDS.approved_domain).toBe("Connected an own domain");
    expect(ACTION_WORDS.refused_domain).toBe("Refused an own domain");
    expect(ACTION_WORDS.cleared_domain).toBe("Took a removed domain out of Vercel");
  });
});

describe("openOrdersWords, before a shop is suspended or removed (DAN-211, text 64)", () => {
  it("says nothing when no order is open", () => {
    expect(openOrdersWords({ count: 0, paidOnlinePence: 0 }, "none")).toBeNull();
  });
  it("counts the open orders and what was paid online", () => {
    expect(openOrdersWords({ count: 2, paidOnlinePence: 780 }, "none")).toBe(
      "2 orders are still open, £7.80 of it paid online. Ask the shop to finish or reject them first. After this, the shop can only refund them in Stripe.",
    );
  });
  it("speaks of one order as one", () => {
    expect(openOrdersWords({ count: 1, paidOnlinePence: 390 }, "none")).toBe(
      "1 order is still open, £3.90 of it paid online. Ask the shop to finish or reject it first. After this, the shop can only refund it in Stripe.",
    );
  });
  it("names Square for a shop that takes its cards there", () => {
    expect(openOrdersWords({ count: 2, paidOnlinePence: 780 }, "square")).toContain("the shop can only refund them in Square.");
  });
  it("leaves the refund out when nothing was paid online", () => {
    expect(openOrdersWords({ count: 2, paidOnlinePence: 0 }, "none")).toBe("2 orders are still open. Ask the shop to finish or reject them first.");
  });
});
