import { describe, expect, it } from "vitest";
import type { Business } from "./api";
import { businessRows } from "./business";
import { when } from "./format";

const SOLE_TRADER: Business = {
  kind: "sole_trader",
  legalName: "Mei Chan",
  companyNumber: null,
  registeredIn: null,
  registeredOffice: null,
  businessAddress: "12 High Street, Reading, RG1 2AB",
  email: "hello@goldendragon.example",
  vatNumber: null,
  allowedAt: "2026-12-26T14:52:23Z",
  allowedBy: "Mei Chan",
};
const names = (business: Business) => businessRows(business).map(({ name }) => name);

describe("who runs a shop, on its page (DAN-312)", () => {
  it("says only what the owner filled in", () => {
    expect(names(SOLE_TRADER)).toEqual(["Legal name", "Business address", "Email for customers", "May agree for it"]);
    expect(names({ ...SOLE_TRADER, vatNumber: "GB123456789" })).toContain("VAT number");
  });

  it("says what kind of business it is under its name", () => {
    const [name] = businessRows(SOLE_TRADER);
    expect(name).toMatchObject({ says: "Mei Chan", under: "Sole trader" });
    expect(businessRows({ ...SOLE_TRADER, kind: "partnership" })[0].under).toBe("Partnership");
    expect(businessRows({ ...SOLE_TRADER, kind: "other" })[0].under).toBe("Another kind of business");
  });

  it("says where a company is registered, with its number and its registered office", () => {
    const company = businessRows({ ...SOLE_TRADER, kind: "company", legalName: "Golden Dragon Foods Ltd", companyNumber: "SC123456", registeredIn: "scotland", registeredOffice: "1 Royal Mile, Edinburgh, EH1 1AA" });
    expect(company[0]).toMatchObject({ says: "Golden Dragon Foods Ltd", under: "Limited company" });
    expect(company[1]).toMatchObject({ name: "Company number", says: "SC123456", under: "Registered in Scotland" });
    expect(company[2]).toMatchObject({ name: "Registered office", says: "1 Royal Mile, Edinburgh, EH1 1AA" });
  });

  it("says who ticked that they may agree for it, and when", () => {
    expect(businessRows(SOLE_TRADER).at(-1)).toMatchObject({ name: "May agree for it", says: "Mei Chan", under: `said so ${when("2026-12-26T14:52:23Z")}` });
  });
});
