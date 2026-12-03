import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminError, createDemoShop, getDemoShops, invite, removeDemoShop, resetLink } from "./api";

function answer(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("invite and reset links", () => {
  it("asks for the email status and returns the link with it", async () => {
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const query = JSON.parse(String(init.body)).query as string;
      expect(query).toContain("emailDelivery { status message }");
      const headers = init.headers as Record<string, string>;
      expect(headers.authorization).toBe("Bearer token");
      return answer({
        data: { invite: { link: "https://online.dan.partners/join#aa", email: "owner@example.com", emailDelivery: { status: "sent", message: null } } },
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    await expect(invite("token", "owner@example.com")).resolves.toEqual({
      link: "https://online.dan.partners/join#aa",
      email: "owner@example.com",
      emailDelivery: { status: "sent", message: null },
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("asks again without the email field when the cloud does not have it, and does not retry a real refusal", async () => {
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const query = JSON.parse(String(init.body)).query as string;
      if (query.includes("emailDelivery")) {
        return answer({ errors: [{ message: 'Unknown field "emailDelivery" on type "LinkResult".', extensions: { code: "GRAPHQL_VALIDATION_FAILED" } }] });
      }
      return answer({ data: { resetLink: { link: "https://online.dan.partners/reset#bb", email: "owner@example.com" } } });
    });
    vi.stubGlobal("fetch", fetchMock);
    await expect(resetLink("token", "shop-1")).resolves.toEqual({ link: "https://online.dan.partners/reset#bb", email: "owner@example.com" });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    fetchMock.mockImplementation(async () => answer({ errors: [{ message: "That shop is closed.", extensions: { code: "closed" } }] }));
    await expect(resetLink("token", "shop-1")).rejects.toBeInstanceOf(AdminError);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

describe("demo shops (DAN-105)", () => {
  it("lists the demos, copies one to a new address and removes one, each with the admin's token", async () => {
    const asked: { query: string; variables: Record<string, unknown> }[] = [];
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      expect((init.headers as Record<string, string>).authorization).toBe("Bearer token");
      const body = JSON.parse(String(init.body)) as { query: string; variables: Record<string, unknown> };
      asked.push(body);
      if (body.query.includes("demoShops")) {
        return answer({ data: { demoShops: [{ id: "s1", name: "Takoyaki Party", addressName: "demo", ordersToday: 3, createdAt: "2026-12-03T10:00:00Z" }] } });
      }
      if (body.query.includes("createDemoShop")) {
        return answer({ data: { createDemoShop: { id: "s2", name: "Lotus Kitchen", addressName: "lotus", ordersToday: 0, createdAt: "2026-12-03T11:00:00Z" } } });
      }
      return answer({ data: { removeDemoShop: true } });
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(getDemoShops("token")).resolves.toEqual([{ id: "s1", name: "Takoyaki Party", addressName: "demo", ordersToday: 3, createdAt: "2026-12-03T10:00:00Z" }]);
    const made = await createDemoShop("token", { addressName: "lotus", name: "Lotus Kitchen", nameZh: "蓮花小廚", from: "demo" });
    expect(made.addressName).toBe("lotus");
    expect(asked[1].query).toContain("createDemoShop(input: $i)");
    expect(asked[1].variables).toEqual({ i: { addressName: "lotus", name: "Lotus Kitchen", nameZh: "蓮花小廚", from: "demo" } });
    await removeDemoShop("token", "s2");
    expect(asked[2].query).toContain("removeDemoShop(shop: $s)");
    expect(asked[2].variables).toEqual({ s: "s2" });
  });

  it("passes on the cloud's refusal of a taken address", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => answer({ errors: [{ message: "Another shop already has that address name.", extensions: { code: "address_taken" } }] })),
    );
    const refused = await createDemoShop("token", { addressName: "demo", name: "Again", nameZh: "", from: "demo" }).catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(AdminError);
    expect((refused as AdminError).code).toBe("address_taken");
  });
});
