import { describe, expect, it } from "vitest";
import { averagePence, figuresOf, onlineShare, orderMark, orderWay, paidWords, periodOf, periodUnder, share, shareText, shortMoney, totalOf, type Usage, type UsagePeriod } from "./usage";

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

  it("says a sum with its pence, a large one without, and one of millions in millions", () => {
    expect([0, 48_620, 99_999, 100_000, 4_981_649].map(shortMoney)).toEqual(["£0.00", "£486.20", "£999.99", "£1,000", "£49,816"]);
    expect([99_999_949, 99_999_950, 123_654_321, 123_456_789_000].map(shortMoney)).toEqual(["£999,999", "£1.00m", "£1.24m", "£1,234.57m"]);
  });

  it("gives Home's figures ready to be read, and no online share where nothing was sold", () => {
    const shops = [usage(period("month", [1200, 1_500_000], [300, 500_000])), usage(period("month", [0, 0], [4, 4000])), null];
    expect(figuresOf(shops, "month")).toEqual({ orders: "1,504", sales: "£20,040", online: "75%", active: "2" });
    expect(figuresOf(shops, "today")).toEqual({ orders: "0", sales: "£0.00", online: "-", active: "0" });
    expect(figuresOf([usage(period("month", [2_400_000, 0], [56_000, 0]))], "month").orders).toBe("2.46m");
  });

  it("puts today's figure under the others, and the last 7 days under today's", () => {
    expect((["today", "week", "month"] as const).map(periodUnder)).toEqual(["week", "today", "today"]);
  });

  it("gives what an order came to on average, and nothing where there was none", () => {
    expect(averagePence(period("week", [2, 3000], [1, 1001]))).toBe(1334);
    expect(averagePence(period("week", [0, 0], [0, 0]))).toBeNull();
  });
});

describe("an order, in words", () => {
  it("says how it stands, also in a word the app does not know yet", () => {
    expect(["new", "preparing", "ready", "completed", "cancelled"].map((status) => orderMark(status).text)).toEqual(["New", "Preparing", "Ready", "Completed", "Cancelled"]);
    expect(orderMark("new").tone).toBe("bad");
    expect(orderMark("out_for_delivery")).toEqual({ text: "Out for delivery", tone: "none" });
  });

  it("says where it came from and how it is received", () => {
    expect(orderWay({ source: "online", fulfilment: "collection" })).toBe("Online, collection");
    expect(orderWay({ source: "counter", fulfilment: "eat_in" })).toBe("Counter, eat in");
    expect(orderWay({ source: "a_kiosk", fulfilment: "by_drone" })).toBe("A kiosk, by drone");
  });

  it("says how it is paid, and that it still has to be", () => {
    expect(["card paid", "at_shop paid", "bank_transfer paid"].map(paidWords)).toEqual(["Paid online", "Paid in person", "Paid by bank transfer"]);
    expect(["card due", "at_shop due", "bank_transfer due"].map(paidWords)).toEqual(["To pay online", "To pay in person", "To pay by bank transfer"]);
    expect(["-", "paid", "voucher used"].map(paidWords)).toEqual(["Paid in person", "Paid", "Voucher used"]);
  });
});
