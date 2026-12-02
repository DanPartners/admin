import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminError, invite, resetLink } from "./api";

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
