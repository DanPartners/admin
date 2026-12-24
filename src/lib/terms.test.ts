import { describe, expect, it } from "vitest";
import type { Activity, Shop } from "./api";
import { acceptanceOf, askedWords, bracketsIn, draftWords, freeVersion, TERMS_BYTES, textOfFile, textProblem, usedVersions, versionProblem } from "./terms";

const NOW = Date.parse("2026-12-24T12:00:00Z");
const CARDS: Shop["cards"] = { till: "none", stripeConnected: false, stripeReady: false, squareConnected: false, squareReady: false, termsAccepted: null, acceptedDeal: null, ownDeal: null };
const shop = (name: string, termsAccepted: string | null, more: Partial<Shop> = {}) => ({ name, status: "open" as Shop["status"], test: false, cards: { ...CARDS, termsAccepted }, ...more });
const line = (action: string, detail: string): Activity => ({ at: "2026-12-24T10:00:00Z", email: "dan@admin.example", action, shop: null, detail });

describe("the name of a version", () => {
  it("knows the names that were used: in the log, by a shop, and the one in force", () => {
    const activity = [line("published_terms", "2026-12-20"), line("withdrew_terms", "2026-12-19"), line("made_ai_key", "2026-12-18")];
    const used = usedVersions({ activity, shops: [shop("Lotus", "2026-11-30"), shop("Mei", null)], inForce: { version: "2026-12-01" } });
    expect([...used].sort()).toEqual(["2026-11-30", "2026-12-01", "2026-12-19", "2026-12-20"]);
    expect(usedVersions({ inForce: null }).size).toBe(0);
  });

  it("offers today, and then today with a letter", () => {
    expect(freeVersion(new Set(), "", NOW)).toBe("2026-12-24");
    expect(freeVersion(new Set(["2026-12-24"]), "", NOW)).toBe("2026-12-24-b");
    expect(freeVersion(new Set(["2026-12-24", "2026-12-24-b"]), "", NOW)).toBe("2026-12-24-c");
    // In summer London's day begins an hour before the cloud's.
    expect(freeVersion(new Set(), "", Date.parse("2026-07-01T23:30:00Z"))).toBe("2026-07-02");
  });

  it("goes on from the date that was typed", () => {
    const used = new Set(["2026-12-24", "2026-12-31", "2026-12-31-b"]);
    expect(freeVersion(used, "2026-12-31", NOW)).toBe("2026-12-31-c");
    expect(freeVersion(used, " 2026-12-31-b ", NOW)).toBe("2026-12-31-c");
    expect(freeVersion(used, "version 2", NOW)).toBe("2026-12-24-b");
  });

  it("still has names after the letter z", () => {
    const used = new Set(["2026-12-24"]);
    for (let turn = 0; turn < 27; turn++) used.add(freeVersion(used, "", NOW));
    expect(used).toContain("2026-12-24-z");
    expect(used).toContain("2026-12-24-28");
  });

  it("is refused when it is empty, too long or used before", () => {
    const used = new Set(["2026-12-23"]);
    expect(versionProblem("2026-12-24", used)).toBeNull();
    expect(versionProblem("  ", used)).toContain("Give the version a name");
    expect(versionProblem(" 2026-12-23 ", used)).toContain("was used before");
    expect(versionProblem("v".repeat(40), used)).toBeNull();
    expect(versionProblem("v".repeat(41), used)).toContain("too long");
    // The cloud counts bytes, and each of these has three.
    expect(versionProblem("條".repeat(14), used)).toContain("too long");
  });
});

describe("the text", () => {
  it("is refused when there is none, or more than the cloud takes", () => {
    expect(textProblem("Dan's terms")).toBeNull();
    expect(textProblem(" \n ")).toBe("Open the file, or paste the text.");
    expect(textProblem("a".repeat(TERMS_BYTES))).toBeNull();
    expect(textProblem("£".repeat(TERMS_BYTES / 2 + 1))).toBe("The text is too long: 200,002 bytes, and 200,000 is the most.");
  });

  it("names what is still in square brackets, each once", () => {
    expect(bracketsIn("Between [Company name] and the shop. [Company name] is at [address].")).toEqual(["[Company name]", "[address]"]);
    expect(bracketsIn("One [that never ends\nand the next line")).toEqual(["[that never ends…"]);
    expect(bracketsIn("Nothing (at all) to fill in")).toEqual([]);
  });

  it("looks like a draft when something is to be filled in, or when it says so near its top", () => {
    expect(draftWords(`${"Terms. ".repeat(80)}The deal is [percent].`)).toBe("[percent] still has to be filled in.");
    expect(draftWords("[a] [b] [c] [d] [e]")).toBe("[a], [b], [c] and 2 more still have to be filled in.");
    expect(draftWords("DRAFT for a solicitor")).toBe("It says draft near its top.");
    expect(draftWords(`${"Terms. ".repeat(80)}An owner publishes a menu draft.`)).toBeNull();
    expect(draftWords("Terms for draughty shops")).toBeNull();
  });
});

describe("a file with the text", () => {
  const utf8 = (text: string) => new TextEncoder().encode(text);

  it("is read in UTF-8, with or without its mark, and with lines that end alike", () => {
    expect(textOfFile(utf8("£1 a month\r\n條款\rend"))).toBe("£1 a month\n條款\nend");
    expect(textOfFile(new Uint8Array([0xef, 0xbb, 0xbf, ...utf8("Terms")]))).toBe("Terms");
  });

  it("keeps its pound signs and quotes when Word saved it on Windows", () => {
    expect(textOfFile(new Uint8Array([0xa3, 0x31, 0x20, 0x44, 0x61, 0x6e, 0x92, 0x73]))).toBe("£1 Dan’s");
    expect(textOfFile(new Uint8Array([0xff, 0xfe, 0xa3, 0x00, 0x31, 0x00]))).toBe("£1");
  });

  it("is refused when it is no text", () => {
    expect(textOfFile(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x00, 0x00]))).toBeNull();
    expect(textOfFile(utf8("%PDF-1.7 and more"))).toBeNull();
    expect(textOfFile(new Uint8Array())).toBe("");
  });
});

describe("who has accepted", () => {
  const SHOPS = [
    shop("Tea", null, { status: "closed" }),
    shop("Lotus", null),
    shop("Phoenix", "2026-12-23"),
    shop("Hung", "2026-11-30"),
    shop("Trial", null, { test: true }),
    shop("Pearl", null, { status: "demo" }),
  ];

  it("counts real shops only, and names the ones that have not, a suspended one last", () => {
    const { real, accepted, others } = acceptanceOf(SHOPS, "2026-12-23");
    expect([accepted, real]).toEqual([1, 4]);
    expect(others.map(({ name }) => name)).toEqual(["Lotus", "Hung", "Tea"]);
  });

  it("asks the owners of test shops too, and nobody for a demo", () => {
    expect(askedWords(SHOPS)).toBe("The owners of 4 real shops and 1 test shop");
    expect(askedWords([shop("Lotus", null)])).toBe("The owner of 1 real shop");
    expect(askedWords([shop("Try", null, { test: true })])).toBe("The owner of 1 test shop");
    expect(askedWords([shop("Demo", null, { status: "demo" })])).toBeNull();
  });
});
