import { describe, expect, it } from "vitest";
import config from "../../next.config";

describe("what every page is sent with", () => {
  it("says which site it is, so that Google shows its sign-in button, and never which page (DAN-227)", async () => {
    const rules = await config.headers!();
    const sent = rules.flatMap((rule) => rule.headers).filter((header) => header.key === "Referrer-Policy");
    expect(sent).toEqual([{ key: "Referrer-Policy", value: "strict-origin" }]);
  });
});
