import { describe, expect, it } from "vitest";
import { matches, matchShop, plain, wantedOf } from "./match";

const SHOP = { id: "65f0a1b2", name: "Mei's Café", addressName: "meis-cafe", ownerEmail: "mei.lin@lotus.example", domains: ["order.kamfung.example"] };

describe("what was typed", () => {
  it("is compared without capitals, accents, spaces, hyphens and apostrophes", () => {
    expect(plain("Mei’s  Café")).toBe("meiscafe");
    expect(plain("meis-cafe")).toBe("meiscafe");
    expect(plain("金鳳凰 燒臘")).toBe("金鳳凰燒臘");
  });

  it("can be a link that somebody sent", () => {
    expect(wantedOf("https://order.dan.partners/meis-cafe?table=4")).toBe("meis-cafe");
    expect(wantedOf("order.dan.partners/meis-cafe/")).toBe("meis-cafe");
    expect(wantedOf("https://meis-cafe.dan.partners/menu")).toBe("meis-cafe");
    expect(wantedOf("https://order.kamfung.example/")).toBe("order.kamfung.example");
    // Not a shop's address, and not a link at all.
    expect(wantedOf("https://online.dan.partners")).toBe("online.dan.partners");
    expect(wantedOf(" mei.lin@lotus.example ")).toBe("mei.lin@lotus.example");
    expect(wantedOf("St. John's")).toBe("St. John's");
    expect(wantedOf("https://order.dan.partners/%E0%A4%A")).toBe("%E0%A4%A");
  });

  it("fits when every word stands somewhere", () => {
    expect(matches("lin cafe", [SHOP.name, SHOP.ownerEmail])).toBe(true);
    expect(matches("lin bakery", [SHOP.name, SHOP.ownerEmail])).toBe(false);
    expect(matches("  ", [SHOP.name])).toBe(true);
  });
});

describe("a shop", () => {
  it("is found by its name first, then by what else belongs to it, and says by what", () => {
    expect(matchShop(SHOP, "meis")).toEqual({ rank: 0, because: null });
    expect(matchShop(SHOP, "MEI'S CAFE")).toEqual({ rank: 0, because: null });
    expect(matchShop(SHOP, "cafe")).toEqual({ rank: 1, because: null });
    expect(matchShop(SHOP, "mei.lin@")).toEqual({ rank: 2, because: "mei.lin@lotus.example" });
    expect(matchShop(SHOP, "kamfung")).toEqual({ rank: 2, because: "order.kamfung.example" });
    expect(matchShop(SHOP, "65f0a1b2")).toEqual({ rank: 2, because: "65f0a1b2" });
    expect(matchShop(SHOP, "cafe lotus.example")).toEqual({ rank: 2, because: "mei.lin@lotus.example" });
    expect(matchShop(SHOP, "cafe kamfung")).toEqual({ rank: 2, because: "order.kamfung.example" });
    expect(matchShop(SHOP, "bakery")).toBeNull();
    expect(matchShop(SHOP, "")).toEqual({ rank: 0, because: null });
  });

  it("is found by the link its customers use", () => {
    expect(matchShop(SHOP, "https://order.dan.partners/meis-cafe")?.rank).toBe(0);
    expect(matchShop(SHOP, "https://order.kamfung.example/menu")).toEqual({ rank: 2, because: "order.kamfung.example" });
  });
});
