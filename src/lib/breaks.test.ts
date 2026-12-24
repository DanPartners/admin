import { describe, expect, it } from "vitest";
import { piecesOf } from "./breaks";

describe("where a line may break", () => {
  it("is after a dot, the @ or a slash inside an address", () => {
    expect(piecesOf("order.dan.partners/lotus-house")).toEqual(["order.", "dan.", "partners/", "lotus-house"]);
    expect(piecesOf("owner@shop24.example")).toEqual(["owner@", "shop24.", "example"]);
    expect(piecesOf("https://admin.dan.partners/mcp")).toEqual(["https://", "admin.", "dan.", "partners/", "mcp"]);
  });

  it("is not inside an amount, nor at the end of a sentence", () => {
    const deal = "Its own deal waits for the owner's yes: 1.5% + 10p on each order paid online, at most £1.00; 100 free orders a month.";
    expect(piecesOf(deal)).toEqual([deal]);
    expect(piecesOf("It waits. Tell the owner…")).toEqual(["It waits. Tell the owner…"]);
  });

  it("changes nothing that is copied by hand", () => {
    const line = "takeaway-orders.lotus.example waits for the owner's record. Points at 203.0.113.7, not Dan.";
    expect(piecesOf(line).join("")).toBe(line);
  });
});
