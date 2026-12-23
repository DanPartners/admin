import { describe, expect, it } from "vitest";
import { ACTION_WORDS, ago, basisPoints, cardsWords, countsAsReal, dealText, dnsCompany, domainFoundWords, domainStatusWords, emailDeliveryWords, money, newDemoInput, newTestShopInput, orderLabel, pence, refuseReason, removeConfirmed, sortDomainRequests, statusTone, statusWords } from "./format";
import type { DomainRequest, Shop } from "./api";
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
    expect(ago("2026-11-25T12:00:00Z", now)).toBe("2 days ago");
  });

  it("still reads older activity entries in words", () => {
    // The shop server went in DAN-94; the cloud's log keeps what was done with it.
    expect(ACTION_WORDS.activated_shop_server).toBe("Switched the shop server on");
    expect(ACTION_WORDS.deactivated_shop_server).toBe("Withdrew the shop server");
    expect(ACTION_WORDS.rotated_key).toBe("Issued a new key");
    expect(ACTION_WORDS.made_test_shop).toBe("Made a test shop");
    expect(ACTION_WORDS.removed_shop).toBe("Removed a shop for good");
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

  it("says a shop's status and its cards in words, and only a suspended one is in red", () => {
    expect((["open", "closed", "demo"] as const).map((status) => statusWords({ status }))).toEqual(["Active", "Suspended", "Demo"]);
    expect((["open", "closed", "demo"] as const).map((status) => statusTone({ status }))).toEqual(["ok", "accent", "quiet"]);
    const cards = { till: "none", stripeConnected: false, stripeReady: false, squareConnected: false, squareReady: false, termsAccepted: null, acceptedDeal: null, ownDeal: null };
    expect(cardsWords(cards)).toBe("No Stripe");
    expect(cardsWords({ ...cards, stripeConnected: true })).toBe("Stripe not finished");
    expect(cardsWords({ ...cards, stripeConnected: true, stripeReady: true })).toBe("Waiting for terms");
    expect(cardsWords({ ...cards, stripeConnected: true, stripeReady: true, termsAccepted: "2026-11-30" })).toBe("On");
    // A shop on Square is never "No Stripe" (DAN-243).
    expect(cardsWords({ ...cards, till: "square" })).toBe("Square not connected");
    expect(cardsWords({ ...cards, till: "square", squareConnected: true })).toBe("Square not finished");
    expect(cardsWords({ ...cards, till: "square", squareConnected: true, squareReady: true, stripeReady: true })).toBe("On, Square");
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

  it("puts own domains in the order Dan works through them and says what the DNS check found (DAN-123)", () => {
    const base = { shop: "s1", shopName: "Golden Dragon", addressName: "golden-dragon", plan: "pro", recordType: "CNAME", recordName: "order", recordValue: "x.vercel-dns-017.com", provider: null, nameserver: null, found: null, foundValue: null, checkedAt: null, reason: null, removedAt: null };
    const at = (status: string, domain: string, requestedAt: string) => ({ ...base, status, domain, requestedAt }) as DomainRequest;
    const sorted = sortDomainRequests([at("refused", "a.example", "2026-12-01T00:00:00Z"), at("waiting", "b.example", "2026-12-01T00:00:00Z"), at("ready", "c.example", "2026-12-03T00:00:00Z"), at("ready", "d.example", "2026-12-02T00:00:00Z"), at("removed", "e.example", "2026-12-01T00:00:00Z")]);
    expect(sorted.map((r) => r.domain)).toEqual(["d.example", "c.example", "e.example", "b.example", "a.example"]);
    expect(domainStatusWords("ready")).toEqual({ text: "Ready to connect", tone: "ok" });
    expect(domainStatusWords("refused").tone).toBe("accent");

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
