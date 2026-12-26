import type { Business } from "./api";
import { when } from "./format";

/** One line about who runs a shop. */
export type BusinessRow = { name: string; says: string; under?: string; /** For the copy button: "the legal name". */ copy?: string };

const KINDS: Record<Business["kind"], string> = {
  company: "Limited company",
  sole_trader: "Sole trader",
  partnership: "Partnership",
  other: "Another kind of business",
};

const PLACES: Record<NonNullable<Business["registeredIn"]>, string> = {
  england_and_wales: "England and Wales",
  scotland: "Scotland",
  northern_ireland: "Northern Ireland",
};

/** Who runs a shop, line by line (DAN-312): only what its owner filled in, and at the end who said that they may agree to Dan's terms for it. */
export function businessRows(business: Business): BusinessRow[] {
  const { companyNumber, registeredIn, registeredOffice, vatNumber } = business;
  return [
    { name: "Legal name", says: business.legalName, under: KINDS[business.kind], copy: "the legal name" },
    ...(companyNumber ? [{ name: "Company number", says: companyNumber, under: registeredIn ? `Registered in ${PLACES[registeredIn]}` : undefined, copy: "the company number" }] : []),
    ...(registeredOffice ? [{ name: "Registered office", says: registeredOffice, copy: "the registered office" }] : []),
    { name: "Business address", says: business.businessAddress, copy: "the business address" },
    { name: "Email for customers", says: business.email, copy: "the email for customers" },
    ...(vatNumber ? [{ name: "VAT number", says: vatNumber, copy: "the VAT number" }] : []),
    { name: "May agree for it", says: business.allowedBy, under: `said so ${when(business.allowedAt)}` },
  ];
}
