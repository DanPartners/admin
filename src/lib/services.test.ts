import { describe, expect, it } from "vitest";
import type { Service } from "./api";
import { serviceMark, servicesWords, termsWords } from "./services";

const service = (name: string, state: Service["state"] = "ok"): Service => ({ name, state, detail: "" });
const ALL = [service("Database"), service("Stripe card payments"), service("Dan's fee"), service("Uber Direct", "off"), service("Google sign-in")];
const but = (name: string, state: Service["state"]) => ALL.map((one) => (one.name === name ? { ...one, state } : one));

describe("whether Dan itself is well", () => {
  it("says only what the cloud knows: its database answers, the rest is set up", () => {
    expect(servicesWords(ALL)).toEqual({ text: "The database answers. Stripe card payments, Dan's fee and Google sign-in are set up.", tone: "ok" });
  });

  it("names what is missing and what to do, and never Uber Direct, which no shop needs", () => {
    expect(servicesWords(but("Stripe card payments", "off"))).toEqual({ text: "Not set up: Stripe card payments. Add its keys to the cloud's settings.", tone: "warn" });
    expect(servicesWords([...but("Stripe card payments", "off"), service("Email", "off")]).text).toBe("Not set up: Stripe card payments and Email. Add their keys to the cloud's settings.");
    expect(servicesWords(but("Dan's fee", "off"))).toEqual({ text: "Dan's fee could not be read from Stripe, so no shop is offered a deal. If that stays, check the fee in Stripe.", tone: "warn" });
    expect(servicesWords(but("Database", "down"))).toEqual({ text: "Database does not answer.", tone: "bad" });
  });

  it("has a word for each in the list", () => {
    expect(ALL.map((one) => serviceMark(one).text)).toEqual(["Answers", "Set up", "Set up", "Not set up", "Set up"]);
    expect(serviceMark(service("Uber Direct", "off")).tone).toBe("none");
    expect(serviceMark(service("Dan's fee", "off"))).toEqual({ text: "Not read", tone: "warn" });
  });

  it("says what follows when no terms are in force", () => {
    expect(termsWords({ version: "2026-12-23", publishedAt: "2026-12-23T10:00:00Z", text: "" }, Date.parse("2026-12-24T10:00:00Z")).text).toBe("Terms 2026-12-23 are in force since 23 Dec.");
    expect(termsWords(null)).toEqual({ text: "No terms are in force: no shop can start taking cards. Publish them in Terms.", tone: "warn" });
  });
});
