import { describe, expect, it } from "vitest";
import { ago, basisPoints, dealText, money, pence } from "./format";
import { AdminError, unwrap } from "./api";

describe("the admin's words and numbers", () => {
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
      "0.5% + 10p, at most £1.00; 100 free card orders a month for 6 months",
    );
    expect(dealText({ percentBp: 300, fixedPence: 0, capPence: 100, freeCardOrders: 100, offerOrdersPerMonth: 0, offerMonths: 0 })).toBe("3%, at most £1.00; first 100 card orders free");
    expect(dealText(null)).toBe("-");
    expect(money(5)).toBe("5p");
    expect(money(990)).toBe("£9.90");
  });

  it("says how long ago a machine called", () => {
    const now = Date.parse("2026-11-27T12:00:00Z");
    expect(ago(null, now)).toBe("never");
    expect(ago("2026-11-27T11:59:40Z", now)).toBe("just now");
    expect(ago("2026-11-27T11:55:00Z", now)).toBe("5 min ago");
    expect(ago("2026-11-25T12:00:00Z", now)).toBe("2 days ago");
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
});
