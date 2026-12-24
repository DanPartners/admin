import { describe, expect, it } from "vitest";

import { menuMove } from "./menu-keys";

describe("menuMove", () => {
  const choices = ["Any", "Active", "Suspended", "Quiet", "Closed"];

  it("goes round with the arrows, and to the ends", () => {
    expect(menuMove("ArrowDown", 0, choices)).toBe(1);
    expect(menuMove("ArrowDown", 4, choices)).toBe(0);
    expect(menuMove("ArrowUp", 0, choices)).toBe(4);
    expect(menuMove("ArrowUp", 3, choices)).toBe(2);
    expect(menuMove("Home", 3, choices)).toBe(0);
    expect(menuMove("End", 0, choices)).toBe(4);
  });

  it("starts at an end when nothing in it has the focus", () => {
    expect(menuMove("ArrowDown", -1, choices)).toBe(0);
    expect(menuMove("ArrowUp", -1, choices)).toBe(4);
  });

  it("goes to the next choice with that letter", () => {
    const names = ["Any", "Activity", "Counter", "AI keys"];
    expect(menuMove("a", 0, names)).toBe(1);
    expect(menuMove("A", 1, names)).toBe(3);
    expect(menuMove("a", 3, names)).toBe(0);
    expect(menuMove("c", 2, names)).toBe(2);
    expect(menuMove("z", 0, names)).toBeNull();
  });

  it("leaves the other keys alone", () => {
    for (const key of ["Enter", " ", "Tab", "Escape", "ArrowLeft"]) {
      expect(menuMove(key, 0, choices)).toBeNull();
    }
    expect(menuMove("ArrowDown", -1, [])).toBeNull();
  });
});
