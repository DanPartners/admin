import { afterEach, describe, expect, it, vi } from "vitest";

/** As they are for the settings of now: the policy names the cloud's address. */
async function rules() {
  vi.resetModules();
  const { default: config } = await import("../../next.config");
  return config.headers!();
}

afterEach(() => vi.unstubAllEnvs());

describe("what every page is sent with", () => {
  it("says which site it is, so that Google shows its sign-in button, and never which page (DAN-227)", async () => {
    const sent = (await rules()).flatMap((rule) => rule.headers).filter((header) => header.key === "Referrer-Policy");
    expect(sent).toEqual([{ key: "Referrer-Policy", value: "strict-origin" }]);
  });

  /** The policy of a page, by the name of each of its lines. */
  async function policy() {
    const page = (await rules()).find((rule) => rule.source === "/:path*")!;
    const { value } = page.headers.find((header) => header.key === "Content-Security-Policy")!;
    return Object.fromEntries(value.split("; ").map((line) => [line.split(" ")[0], line.split(" ").slice(1).join(" ")]));
  }

  it("lets a page load from and send to nobody but this site, Dan's cloud and Google's sign-in (DAN-281)", async () => {
    vi.stubEnv("NEXT_PUBLIC_DAN_CLOUD_URL", "https://cloud.example/");
    vi.stubEnv("NEXT_PUBLIC_DAN_STAND_IN_GOOGLE", "http://127.0.0.1:9140");
    expect(await policy()).toEqual({
      "default-src": "'self'",
      "script-src": "'self' 'unsafe-inline' https://accounts.google.com/gsi/client",
      "style-src": "'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
      "img-src": "'self' data:",
      "connect-src": "'self' https://cloud.example https://accounts.google.com/gsi/",
      "frame-src": "https://accounts.google.com/gsi/",
      "object-src": "'none'",
      "base-uri": "'none'",
      "form-action": "'self'",
      "frame-ancestors": "'none'",
    });
  });

  it("lets more through while the app is being worked on, and only then", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_DAN_STAND_IN_GOOGLE", "http://127.0.0.1:9140");
    const lines = await policy();
    expect(lines["script-src"]).toContain("'unsafe-eval'");
    expect(lines["connect-src"]).toBe("'self' http://localhost:2290 https://accounts.google.com/gsi/ ws: http://127.0.0.1:9140");
  });
});
