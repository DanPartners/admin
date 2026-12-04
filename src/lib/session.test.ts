import { describe, expect, it } from "vitest";
import { parseSession } from "./session";

const NOW = Date.parse("2026-12-04T12:00:00Z");

describe("the stored admin sign-in (DAN-124)", () => {
  it("keeps a sign-in that has not ended", () => {
    const raw = JSON.stringify({ token: "dadm_x", email: "admin@slashie.app", endsAt: "2027-01-03T12:00:00Z" });
    expect(parseSession(raw, NOW)).toEqual({ token: "dadm_x", email: "admin@slashie.app", endsAt: "2027-01-03T12:00:00Z" });
  });

  it("drops one that has ended, is incomplete or is not JSON", () => {
    expect(parseSession(JSON.stringify({ token: "dadm_x", email: "a@b.c", endsAt: "2026-12-04T11:59:00Z" }), NOW)).toBeNull();
    expect(parseSession(JSON.stringify({ token: "dadm_x", email: "a@b.c" }), NOW)).toBeNull();
    expect(parseSession(JSON.stringify({ email: "a@b.c", endsAt: "2027-01-03T12:00:00Z" }), NOW)).toBeNull();
    expect(parseSession("{not json", NOW)).toBeNull();
    expect(parseSession("null", NOW)).toBeNull();
    expect(parseSession(null, NOW)).toBeNull();
  });

  it("keeps only the three fields", () => {
    const raw = JSON.stringify({ token: "dadm_x", email: "a@b.c", endsAt: "2027-01-03T12:00:00Z", extra: "no" });
    expect(Object.keys(parseSession(raw, NOW) ?? {})).toEqual(["token", "email", "endsAt"]);
  });
});
