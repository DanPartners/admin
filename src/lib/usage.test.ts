import { describe, expect, it } from "vitest";
import { onlineShare, periodOf, share, shareText, sortShops, totalOf, type Usage, type UsagePeriod } from "./usage";

function period(key: UsagePeriod["key"], online: [number, number], counter: [number, number]): UsagePeriod {
  return {
    key,
    orders: online[0] + counter[0],
    salesPence: online[1] + counter[1],
    bySource: [
      { key: "online", orders: online[0], salesPence: online[1] },
      { key: "counter", orders: counter[0], salesPence: counter[1] },
      { key: "phone", orders: 0, salesPence: 0 },
    ],
    byFulfilment: [],
    byPayment: [],
  };
}

const usage = (month: UsagePeriod): Usage => ({ periods: [period("today", [0, 0], [0, 0]), period("week", [0, 0], [0, 0]), month], ordersEver: month.orders, lastOrderAt: null, lastSignInAt: null });

describe("a shop's usage", () => {
  it("says a share as a whole percent, and nothing where nothing was sold", () => {
    expect(share(1, 3)).toBe(33);
    expect(share(2, 3)).toBe(67);
    expect(share(0, 0)).toBeNull();
    expect(shareText(620, 1000)).toBe("62%");
    expect(shareText(0, 0)).toBe("-");
  });

  it("gives the online part of sales by amount", () => {
    expect(onlineShare(period("month", [1, 7500], [9, 2500]))).toBe(75);
    expect(onlineShare(period("month", [0, 0], [0, 0]))).toBeNull();
  });

  it("reads a period the cloud did not give as nothing counted", () => {
    expect(periodOf(null, "week")).toMatchObject({ key: "week", orders: 0, salesPence: 0 });
  });

  it("adds shops up for the platform, and counts the ones that took an order", () => {
    const { period: all, active } = totalOf([usage(period("month", [2, 3000], [1, 1000])), usage(period("month", [0, 0], [4, 4000])), usage(period("month", [0, 0], [0, 0])), null], "month");
    expect(active).toBe(2);
    expect(all.orders).toBe(7);
    expect(all.salesPence).toBe(8000);
    expect(all.bySource.find((split) => split.key === "counter")).toEqual({ key: "counter", orders: 5, salesPence: 5000 });
    expect(onlineShare(all)).toBe(38);
  });

  it("puts the shops in the order picked, for the period, with level ones as they came and ones that sold nothing last (DAN-226)", () => {
    const shop = (name: string, month: UsagePeriod) => ({ name, usage: usage(month) });
    const shops = [
      shop("Newest", period("month", [0, 0], [0, 0])),
      shop("Counter", period("month", [0, 0], [9, 2500])),
      shop("Online", period("month", [3, 7500], [1, 2500])),
      shop("Oldest", period("month", [0, 0], [9, 2500])),
    ];
    const names = (order: Parameters<typeof sortShops>[1], key: Parameters<typeof sortShops>[2] = "month") => sortShops(shops, order, key).map((one) => one.name);
    expect(names("newest")).toEqual(["Newest", "Counter", "Online", "Oldest"]);
    expect(names("orders")).toEqual(["Counter", "Oldest", "Online", "Newest"]);
    expect(names("sales")).toEqual(["Online", "Counter", "Oldest", "Newest"]);
    expect(names("online")).toEqual(["Online", "Counter", "Oldest", "Newest"]);
    // Another period, in which nobody sold a thing: as they came.
    expect(names("sales", "today")).toEqual(["Newest", "Counter", "Online", "Oldest"]);
    expect(shops[0].name).toBe("Newest");
  });
});
