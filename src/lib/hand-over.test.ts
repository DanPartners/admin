import { describe, expect, it } from "vitest";
import { handedOver, handOverCookie, isOtherBrowser, NO_HAND_OVER } from "./hand-over";

const SESSION = { token: "dadm_x", email: "admin@slashie.app", endsAt: "2027-01-03T12:00:00Z" };
const pair = (cookie: string) => cookie.split("; ")[0];

describe("the sign-in an iPhone's app takes along from Safari (DAN-227)", () => {
  it("comes out of the cookie as it went in, whatever stands beside it", () => {
    const own = pair(handOverCookie(SESSION));
    expect(JSON.parse(handedOver(own) ?? "")).toEqual(SESSION);
    expect(JSON.parse(handedOver(`a=1; ${own}; b=x=y`) ?? "")).toEqual(SESSION);
  });

  it("goes with one page only, over HTTPS, never from another site, and for an hour at most", () => {
    const [, ...rules] = handOverCookie(SESSION).split("; ");
    expect(rules).toEqual(["Path=/put-on-this-phone", "Max-Age=3600", "SameSite=Strict", "Secure"]);
  });

  it("is taken away by the same name and path", () => {
    expect(NO_HAND_OVER).toBe("__Secure-dan-admin-sign-in=; Path=/put-on-this-phone; Max-Age=0; SameSite=Strict; Secure");
  });

  it("is nothing when it did not come along, is empty or is broken", () => {
    expect(handedOver("")).toBeNull();
    expect(handedOver("a=1; dan-admin-sign-in=2; __Secure-dan-admin-sign-in-2=3")).toBeNull();
    expect(handedOver("__Secure-dan-admin-sign-in=")).toBeNull();
    expect(handedOver("__Secure-dan-admin-sign-in=%E0%A4%A")).toBeNull();
  });

  it("holds nothing but the three fields", () => {
    const wider = { ...SESSION, other: "no" };
    expect(Object.keys(JSON.parse(handedOver(pair(handOverCookie(wider))) ?? ""))).toEqual(["token", "email", "endsAt"]);
  });
});

describe("a browser on an iPhone that is not Safari", () => {
  it("is known by its own name", () => {
    const start = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
    expect(isOtherBrowser(`${start} CriOS/143.0.0.0 Mobile/15E148 Safari/604.1`)).toBe(true);
    expect(isOtherBrowser(`${start} FxiOS/146.0 Mobile/15E148 Safari/605.1.15`)).toBe(true);
    expect(isOtherBrowser(`${start} Version/26.1 Mobile/15E148 Safari/604.1`)).toBe(false);
  });
});
