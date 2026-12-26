import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AdminError,
  MCP_URL,
  approveDomain,
  clearRemovedDomain,
  createDemoShop,
  draftShopMenuCsv,
  getAiKeys,
  getDemoShops,
  getDomainRequests,
  getMainAddress,
  getMe,
  getShop,
  getUsages,
  getWaitlist,
  gql,
  invite,
  makeAiKey,
  makeTestShop,
  refuseDomain,
  remakeBuiltInDemos,
  removeDemoShop,
  removeFromWaitlist,
  removeShop,
  resetLink,
  revokeAiKey,
  setDemoSubdomain,
  signOut,
  signOutEverywhere,
  watchCalls,
  type DomainRequest,
} from "./api";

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

  it("has no link to show once the cloud has emailed an owner's reset link (DAN-294)", async () => {
    const made = { link: null, email: "owner@example.com", emailDelivery: { status: "sent", message: null } };
    vi.stubGlobal("fetch", vi.fn(async () => answer({ data: { resetLink: made } })));
    await expect(resetLink("token", "shop-1")).resolves.toEqual(made);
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

describe("what strangers typed", () => {
  it("comes without the marks that turn text round, but for an email, by which the cloud finds somebody", async () => {
    const answers = [{ at: "", shopType: "", shopName: "Lotus \u202Eesuoh", pos: "", services: ["\u2066Cards\u2069"], heardFrom: "", message: "Hello, 你好" }];
    vi.stubGlobal("fetch", vi.fn(async () => answer({ data: { waitlist: [{ email: "mei\u202E@lotus.example", answers }] } })));
    const [entry] = await getWaitlist("token");
    expect(entry.answers[0]).toMatchObject({ shopName: "Lotus esuoh", services: ["Cards"], message: "Hello, 你好" });
    expect(entry.email).toBe("mei\u202E@lotus.example");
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

  it("asks for each demo's own address and switches it, refused for a shop that is not a demo (DAN-121)", async () => {
    const asked: { query: string; variables: Record<string, unknown> }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        expect((init.headers as Record<string, string>).authorization).toBe("Bearer token");
        const body = JSON.parse(String(init.body)) as { query: string; variables: Record<string, unknown> };
        asked.push(body);
        if (body.variables.s === "lotus") {
          return answer({ errors: [{ message: "Only a demo shop's address can be switched here.", extensions: { code: "not_a_demo" } }] });
        }
        return answer({
          data: {
            setDemoSubdomain: { id: "s1", name: "Pearl Party", addressName: "pearl-party", ordersToday: 0, createdAt: "2026-12-03T10:00:00Z", subdomain: false, subdomainAddress: "https://pearl-party.dan.partners" },
          },
        });
      }),
    );
    const off = await setDemoSubdomain("token", "s1", false);
    expect(off.subdomain).toBe(false);
    expect(off.subdomainAddress).toBe("https://pearl-party.dan.partners");
    expect(asked[0].query).toContain("setDemoSubdomain(shop: $s, on: $on)");
    expect(asked[0].query).toContain("subdomain subdomainAddress");
    expect(asked[0].variables).toEqual({ s: "s1", on: false });
    const refused = await setDemoSubdomain("token", "lotus", true).catch((error: unknown) => error);
    expect((refused as AdminError).code).toBe("not_a_demo");
  });

  it("says in this app's English why an own address is not switched on, where the cloud says it in two languages (DAN-258)", async () => {
    const both = {
      address_not_ready: "This address does not work yet. Your QR codes stay on the address that always works. 這個網址暫時未能使用。你的二維碼會繼續使用一定能用的網址。",
      address_not_checked: "Dan could not check just now. Try again in a few minutes. Dan 暫時未能檢查，請幾分鐘後再試。",
    };
    const words = {
      address_not_ready: "This address does not work yet. Your QR codes stay on the address that always works.",
      address_not_checked: "Dan could not check just now. Try again in a few minutes.",
    };
    for (const code of ["address_not_ready", "address_not_checked"] as const) {
      vi.stubGlobal("fetch", vi.fn(async () => answer({ errors: [{ message: both[code], extensions: { code } }] })));
      const refused = await setDemoSubdomain("token", "s1", true).catch((error: unknown) => error);
      expect(refused).toBeInstanceOf(AdminError);
      expect(refused).toMatchObject({ code, message: words[code] });
    }
  });

  it("asks for a shop's main address only when it is wanted, so that a cloud without it still shows the shop (DAN-258)", async () => {
    const asked: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        const { query } = JSON.parse(String(init.body)) as { query: string };
        asked.push(query);
        return answer({ data: { shop: { mainAddress: "https://lotus.example", domains: ["lotus.example"], subdomainAddress: "https://lotus.dan.partners" } } });
      }),
    );
    // Its own addresses come in the same answer as the main one.
    await expect(getMainAddress("token", "s1")).resolves.toEqual({ mainAddress: "https://lotus.example", domains: ["lotus.example"], subdomainAddress: "https://lotus.dan.partners" });
    expect(asked[0]).toMatch(/\bdomains\b/);
    await getShop("token", "s1");
    // As a word of its own: "subdomainAddress" ends the same way.
    expect(asked[0]).toMatch(/\bmainAddress\b/);
    expect(asked[1]).not.toMatch(/\bmainAddress\b/);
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

describe("AI keys and the built-in demos (DAN-116)", () => {
  const key = { id: "k1", name: "Claude cloud", hint: "9f3a", madeBy: "admin@slashie.app", createdAt: "2026-12-03T12:00:00Z", lastUsedAt: null, revokedAt: null, revokedBy: null };

  it("makes, lists and revokes keys and remakes the demos, each with the admin's token", async () => {
    const asked: { query: string; variables: Record<string, unknown> }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        expect((init.headers as Record<string, string>).authorization).toBe("Bearer token");
        const body = JSON.parse(String(init.body)) as { query: string; variables: Record<string, unknown> };
        asked.push(body);
        if (body.query.includes("makeAiKey")) return answer({ data: { makeAiKey: { key: `dan_ak_${"0".repeat(60)}9f3a`, aiKey: key } } });
        if (body.query.includes("revokeAiKey")) return answer({ data: { revokeAiKey: { ...key, revokedAt: "2026-12-03T13:00:00Z", revokedBy: "admin@slashie.app" } } });
        if (body.query.includes("remakeBuiltInDemos")) return answer({ data: { remakeBuiltInDemos: [{ id: "s3", name: "Golden Dragon", addressName: "golden-dragon", ordersToday: 0, createdAt: "2026-12-03T13:00:00Z" }] } });
        return answer({ data: { aiKeys: [key] } });
      }),
    );

    const made = await makeAiKey("token", "Claude cloud");
    expect(made.key.startsWith("dan_ak_")).toBe(true);
    expect(made.aiKey.hint).toBe("9f3a");
    expect(asked[0].variables).toEqual({ n: "Claude cloud" });
    await expect(getAiKeys("token")).resolves.toEqual([key]);
    expect(asked[1].query).not.toContain(" key ");
    const revoked = await revokeAiKey("token", "k1");
    expect(revoked.revokedBy).toBe("admin@slashie.app");
    expect(asked[2].variables).toEqual({ id: "k1" });
    const remade = await remakeBuiltInDemos("token");
    expect(remade.map((shop) => shop.addressName)).toEqual(["golden-dragon"]);
  });

  it("names the MCP address on the cloud", () => {
    expect(MCP_URL).toMatch(/\/mcp$/);
  });

  it("passes on the cloud's refusal of a 21st working key", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => answer({ errors: [{ message: "20 AI keys already work. Revoke one first.", extensions: { code: "too_many_keys" } }] })));
    const refused = await makeAiKey("token", "One more").catch((error: unknown) => error);
    expect((refused as AdminError).code).toBe("too_many_keys");
  });
});

describe("owners' own domains (DAN-123)", () => {
  const ready: DomainRequest = {
    shop: "s1",
    shopName: "Golden Dragon",
    addressName: "golden-dragon",
    plan: "pro",
    domain: "order.goldendragon.co.uk",
    status: "ready",
    recordType: "CNAME",
    recordName: "order",
    recordValue: "b9873fdfead3f38d.vercel-dns-017.com",
    provider: "Cloudflare",
    nameserver: "dina.ns.cloudflare.com",
    found: null,
    foundValue: null,
    checkedAt: "2026-12-04T10:00:00Z",
    requestedAt: "2026-12-04T09:00:00Z",
    reason: null,
    removedAt: null,
  };

  it("lists the domains, connects one, refuses one with a reason and clears a removed one, each with the admin's token", async () => {
    const asked: { query: string; variables: Record<string, unknown> }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        expect((init.headers as Record<string, string>).authorization).toBe("Bearer token");
        const body = JSON.parse(String(init.body)) as { query: string; variables: Record<string, unknown> };
        asked.push(body);
        if (body.query.includes("approveDomain")) return answer({ data: { approveDomain: { domains: ["order.goldendragon.co.uk"] } } });
        if (body.query.includes("refuseDomain")) return answer({ data: { refuseDomain: { ...ready, status: "refused", reason: "Not this shop's domain." } } });
        if (body.query.includes("clearRemovedDomain")) return answer({ data: { clearRemovedDomain: true } });
        return answer({ data: { domainRequests: [ready] } });
      }),
    );

    await expect(getDomainRequests("token")).resolves.toEqual([ready]);
    expect(asked[0].query).toContain("recordValue");
    expect(asked[0].query).toContain("foundValue");
    await expect(approveDomain("token", "s1", "order.goldendragon.co.uk")).resolves.toEqual(["order.goldendragon.co.uk"]);
    expect(asked[1].variables).toEqual({ s: "s1", d: "order.goldendragon.co.uk" });
    const refused = await refuseDomain("token", "s1", "order.goldendragon.co.uk", "Not this shop's domain.");
    expect(refused.status).toBe("refused");
    expect(asked[2].variables).toEqual({ s: "s1", d: "order.goldendragon.co.uk", r: "Not this shop's domain." });
    await expect(clearRemovedDomain("token", "s1", "order.goldendragon.co.uk")).resolves.toBe(true);
  });

  it("passes on the cloud's refusal to connect a domain for a shop on Basic", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => answer({ errors: [{ message: "Your own domain is part of Dan Pro.", extensions: { code: "not_in_plan" } }] })));
    const refused = await approveDomain("token", "s1", "order.goldendragon.co.uk").catch((error: unknown) => error);
    expect((refused as AdminError).code).toBe("not_in_plan");
  });
});

describe("staying signed in (DAN-124)", () => {
  it("asks who is signed in and when the sign-in ends", async () => {
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      expect(JSON.parse(String(init.body)).query).toBe("{ me { email endsAt } }");
      expect((init.headers as Record<string, string>).authorization).toBe("Bearer token");
      return answer({ data: { me: { email: "admin@slashie.app", endsAt: "2027-01-03T12:00:00Z" } } });
    });
    vi.stubGlobal("fetch", fetchMock);
    await expect(getMe("token")).resolves.toEqual({ email: "admin@slashie.app", endsAt: "2027-01-03T12:00:00Z" });
  });

  it("signs out everywhere and says how many sign-ins ended", async () => {
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      expect(JSON.parse(String(init.body)).query).toBe("mutation { signOutEverywhere }");
      return answer({ data: { signOutEverywhere: 3 } });
    });
    vi.stubGlobal("fetch", fetchMock);
    await expect(signOutEverywhere("token")).resolves.toBe(3);
  });

  it("passes on an ended sign-in as unauthorized", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => answer({ data: null, errors: [{ message: "Sign in with Google first.", extensions: { code: "unauthorized" } }] })));
    await expect(getMe("old")).rejects.toMatchObject({ code: "unauthorized" });
  });
});

describe("a menu draft for a shop (DAN-144)", () => {
  it("sends the CSV and its file name, and answers what was saved", async () => {
    const saved = { shop: "a1b2c3d4e5f60718", id: "import-1", items: 2, pricesMissing: 0, toCheck: 0, summary: "Saved a menu draft with 2 items (0 still need a price, 0 to check). Nothing was published." };
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { query: string; variables: Record<string, unknown> };
      expect(body.query).toContain("draftShopMenuCsv(shop: $s, csv: $c, sourceName: $n)");
      expect(body.variables).toEqual({ s: "lotus", c: "number,name_en\n1,Soup", n: "lotus.csv" });
      expect((init.headers as Record<string, string>).authorization).toBe("Bearer token");
      return answer({ data: { draftShopMenuCsv: saved } });
    });
    vi.stubGlobal("fetch", fetchMock);
    await expect(draftShopMenuCsv("token", "lotus", "number,name_en\n1,Soup", "lotus.csv")).resolves.toEqual(saved);
  });

  it("passes on the cloud's refusal", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => answer({ errors: [{ message: "That shop is suspended. Restore it first.", extensions: { code: "shop_closed" } }] })),
    );
    await expect(draftShopMenuCsv("token", "shut", "x", "x.csv")).rejects.toMatchObject({ code: "shop_closed", message: "That shop is suspended. Restore it first." });
  });
});

describe("test shops and removing a shop for good (DAN-160)", () => {
  it("makes a test shop and answers it with the owner's password link, with the admin's token", async () => {
    const asked: { query: string; variables: Record<string, unknown> }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        expect((init.headers as Record<string, string>).authorization).toBe("Bearer token");
        asked.push(JSON.parse(String(init.body)));
        return answer({
          data: {
            makeTestShop: {
              shop: { id: "s3", name: "Test Cafe", addressName: "test-cafe", test: true, plan: "BASIC" },
              passwordLink: { link: "https://online.dan.partners/reset#t", email: "mock+test-cafe@dan.partners", emailDelivery: { status: "sent", message: null } },
            },
          },
        });
      }),
    );
    const input = { addressName: "test-cafe", name: "Test Cafe", nameZh: "", from: "mill-lane", plan: "BASIC" as const, ownerEmail: "mock+test-cafe@dan.partners" };
    const made = await makeTestShop("token", input);
    expect(made.shop.addressName).toBe("test-cafe");
    expect(made.passwordLink.email).toBe("mock+test-cafe@dan.partners");
    expect(asked[0].query).toContain("makeTestShop(input: $i)");
    expect(asked[0].query).toContain("passwordLink { link email emailDelivery { status message } }");
    expect(asked[0].variables).toEqual({ i: input });
  });

  it("sends the typed address name with the shop to remove, and passes on the cloud's refusal", async () => {
    const asked: { query: string; variables: Record<string, unknown> }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        const body = JSON.parse(String(init.body)) as { query: string; variables: Record<string, string> };
        asked.push(body);
        if (body.variables.c !== "test-cafe") return answer({ errors: [{ message: "Type the shop's address name to remove it.", extensions: { code: "confirm_address_name" } }] });
        return answer({ data: { removeShop: true } });
      }),
    );
    await expect(removeShop("token", "s3", "test-cafe")).resolves.toBe(true);
    expect(asked[0].query).toContain("removeShop(shop: $s, confirmAddressName: $c)");
    expect(asked[0].variables).toEqual({ s: "s3", c: "test-cafe" });
    await expect(removeShop("token", "s3", "test")).rejects.toMatchObject({ code: "confirm_address_name", reasons: [] });
  });

  it("passes on why a shop's records are still needed (DAN-318)", async () => {
    const needed = { message: "The records of this shop are still needed, so it cannot be removed.", extensions: { code: "records_needed", reasons: ["orders_kept", "order_open"] } };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => answer({ errors: [needed] })),
    );
    await expect(removeShop("token", "s3", "test-cafe")).rejects.toMatchObject({ code: "records_needed", message: needed.message, reasons: ["orders_kept", "order_open"] });
  });
});

describe("when no answer comes (DAN-227)", () => {
  /** A cloud that says nothing until the call gives up. */
  const silent = () => vi.fn((_url: string, init: RequestInit) => new Promise((_, reject) => init.signal!.addEventListener("abort", () => reject(init.signal!.reason))));

  it("gives up after a while, and says that an action may have been done", async () => {
    vi.stubGlobal("fetch", silent());
    await expect(gql("{ me { email } }", {}, "token", 0.01)).rejects.toMatchObject({ code: "no_answer", message: "The Dan cloud did not answer in time." });
    await expect(gql("mutation { closeShop }", {}, "token", 0.01)).rejects.toMatchObject({ code: "no_answer", message: "The Dan cloud did not answer in time. It may have done it all the same, so look before you try again." });
  });

  it("tells a connection that failed from an answer that nobody can read", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    await expect(gql("{ me { email } }")).rejects.toMatchObject({ code: "unreachable" });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>Bad gateway</html>", { status: 502 })));
    await expect(gql("{ me { email } }")).rejects.toMatchObject({ code: "bad_answer" });
  });

  it("tells the frame how each signed-in call ended, and nobody else's", async () => {
    const heard: unknown[] = [];
    const stop = watchCalls((end) => heard.push(end));
    vi.stubGlobal("fetch", vi.fn(async () => answer({ data: { me: {} } })));
    await gql("{ me { email } }", {}, "one");
    await gql("{ me { email } }");
    vi.stubGlobal("fetch", vi.fn(async () => answer({ errors: [{ message: "Sign in with Google first.", extensions: { code: "unauthorized" } }] })));
    await gql("{ me { email } }", {}, "two").catch(() => {});
    stop();
    await gql("{ me { email } }", {}, "three").catch(() => {});
    expect(heard).toEqual([
      { token: "one", code: null },
      { token: "two", code: "unauthorized" },
    ]);
  });

  it("knows whether the cloud heard a sign-out: also when that sign-in had ended already", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => answer({ data: { signOut: true } })));
    await expect(signOut("token")).resolves.toBe(true);
    vi.stubGlobal("fetch", vi.fn(async () => answer({ errors: [{ message: "Sign in with Google first.", extensions: { code: "unauthorized" } }] })));
    await expect(signOut("token")).resolves.toBe(true);
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    await expect(signOut("token")).resolves.toBe(false);
  });
});

describe("the figures of every shop (DAN-227)", () => {
  const usage = { ordersEver: 1 };

  it("come in one answer", async () => {
    const fetchMock = vi.fn(async () => answer({ data: { shops: [{ id: "s1", usage }] } }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(getUsages("token")).resolves.toEqual({ s1: usage });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("miss only the shop that cannot be read", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        const { query, variables } = JSON.parse(String(init.body)) as { query: string; variables: { id?: string } };
        const broken = answer({ data: null, errors: [{ message: "The Dan cloud could not do that. Try again later.", extensions: { code: "internal" } }] });
        if (query === "{ shops { id } }") return answer({ data: { shops: [{ id: "s1" }, { id: "s2" }, { id: "s3" }] } });
        if (!variables.id || variables.id === "s2") return broken;
        return answer({ data: { shop: { usage } } });
      }),
    );
    await expect(getUsages("token")).resolves.toEqual({ s1: usage, s2: null, s3: usage });
  });

  it("are not asked for shop by shop when nobody answers, or the sign-in has ended", async () => {
    const fetchMock = vi.fn(async () => answer({ errors: [{ message: "Sign in with Google first.", extensions: { code: "unauthorized" } }] }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(getUsages("token")).rejects.toMatchObject({ code: "unauthorized" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("taking somebody off the waiting list (DAN-227)", () => {
  it("names them by their email, and says whether they were on it", async () => {
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      expect(JSON.parse(String(init.body))).toEqual({ query: "mutation($e: String!) { removeFromWaitlist(email: $e) }", variables: { e: "mei@pagoda.example" } });
      return answer({ data: { removeFromWaitlist: true } });
    });
    vi.stubGlobal("fetch", fetchMock);
    await expect(removeFromWaitlist("token", "mei@pagoda.example")).resolves.toBe(true);
  });
});
