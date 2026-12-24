import { describe, expect, it } from "vitest";

import { placeMenu, pullCloses } from "./layers";

const VIEW = { width: 1280, height: 800 };
const MENU = { width: 240, height: 200 };

function button(left: number, top: number) {
  return { left, right: left + 100, top, bottom: top + 36 };
}

describe("where a menu goes", () => {
  it("is under the button, level with its left side", () => {
    expect(placeMenu(button(300, 100), MENU, VIEW)).toEqual({
      left: 300,
      top: 142,
    });
  });

  it("is level with the right side of a button near the right edge", () => {
    expect(placeMenu(button(1160, 100), MENU, VIEW).left).toBe(1020);
  });

  it("is over a button at the foot of the window", () => {
    expect(placeMenu(button(20, 750), MENU, VIEW)).toEqual({
      left: 20,
      top: 544,
    });
  });

  it("stays inside the window where neither side has room", () => {
    const view = { width: 260, height: 220 };
    expect(placeMenu(button(100, 90), MENU, view)).toEqual({ left: 12, top: 12 });
  });
});

describe("pulling a sheet down", () => {
  it("closes it past 80 pixels, however slow", () => {
    expect(pullCloses(81, 4000)).toBe(true);
    expect(pullCloses(79, 4000)).toBe(false);
  });

  it("closes it with a flick, and not with a tap that slipped", () => {
    expect(pullCloses(40, 60)).toBe(true);
    expect(pullCloses(12, 10)).toBe(false);
  });
});
