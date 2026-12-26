import { afterEach, describe, expect, it, vi } from "vitest";
import { API_URL } from "./api";
import { fetchOrdersFile, longestDays, makeOrdersFile } from "./orders-file";

/** Answers every call with this, and keeps what was asked. */
function answering(answer: Response | (() => Promise<Response>)) {
  const asked: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal("fetch", (url: string, init: RequestInit = {}) => {
    asked.push({ url, init });
    return typeof answer === "function" ? answer() : Promise.resolve(answer);
  });
  return asked;
}

const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a shop's orders as a file, for an owner who asks (DAN-318)", () => {
  it("starts with as many whole months as one file covers, by the calendar in London", () => {
    expect(longestDays(Date.parse("2026-12-26T20:00:00Z"))).toEqual({ from: "2025-12-01", to: "2026-12-26" });
    expect(longestDays(Date.parse("2027-01-31T12:00:00Z"))).toEqual({ from: "2026-01-01", to: "2027-01-31" });
    // Half past midnight on 1 July in London, and still June in UTC.
    expect(longestDays(Date.parse("2026-06-30T23:30:00Z"))).toEqual({ from: "2025-07-01", to: "2026-07-01" });
  });

  it("asks the cloud for the shop's days with the admin's token, and passes on its refusal", async () => {
    const made = { link: "shops/s1/files/key", orderCount: 2, cancelledCount: 1, totalPence: 1560 };
    const asked = answering(json({ data: { downloadOrders: made } }));
    await expect(makeOrdersFile("token", "s1", { from: "2025-12-01", to: "2026-12-26" })).resolves.toEqual(made);
    expect(JSON.parse(String(asked[0].init.body)).variables).toEqual({ shop: "s1", from: "2025-12-01", to: "2026-12-26" });
    expect(new Headers(asked[0].init.headers).get("authorization")).toBe("Bearer token");
    answering(json({ errors: [{ message: "One file covers up to 13 months. Choose fewer days.", extensions: { code: "period_too_long" } }] }));
    await expect(makeOrdersFile("token", "s1", { from: "2020-01-01", to: "2026-12-26" })).rejects.toMatchObject({ code: "period_too_long" });
  });

  it("fetches the file behind the link, under the name the cloud gives it, and without the sign-in", async () => {
    const asked = answering(new Response("\ufeffOrder\r\n1001\r\n", { headers: { "content-disposition": 'attachment; filename="orders-lotus-2025-12-01-to-2026-12-26.csv"' } }));
    const { name, file } = await fetchOrdersFile("shops/s1/files/key");
    expect(asked[0].url).toBe(`${API_URL}/shops/s1/files/key`);
    expect(new Headers(asked[0].init.headers).has("authorization")).toBe(false);
    expect(name).toBe("orders-lotus-2025-12-01-to-2026-12-26.csv");
    // With the mark Excel needs to read the Chinese names.
    expect([...new Uint8Array(await file.arrayBuffer())].slice(0, 4)).toEqual([0xef, 0xbb, 0xbf, 0x4f]);
  });

  it("has no file for a link that has ended, or for a download that broke off", async () => {
    const broke = { code: "download_broke", message: "The download broke off, and no file was saved. Try again." };
    answering(new Response("This link does not work any more.", { status: 404 }));
    await expect(fetchOrdersFile("shops/s1/files/old")).rejects.toMatchObject(broke);
    const half = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("Order\r\n1001"));
        controller.error(new TypeError("network error"));
      },
    });
    answering(new Response(half));
    await expect(fetchOrdersFile("shops/s1/files/key")).rejects.toMatchObject(broke);
    answering(() => Promise.reject(new TypeError("Failed to fetch")));
    await expect(fetchOrdersFile("shops/s1/files/key")).rejects.toMatchObject(broke);
  });
});
