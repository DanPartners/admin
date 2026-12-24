import { describe, expect, it } from "vitest";
import { isHasty, isSecondPress } from "./double-press";

const press = (detail: number, timeStamp: number) => ({ detail, timeStamp });

describe("the second press of a double click", () => {
  it("is what a mouse counts as one, so a quick press somewhere else is not", () => {
    expect(isSecondPress(press(2, 1450), 1000, true)).toBe(true);
    expect(isSecondPress(press(1, 1050), 1000, true)).toBe(false);
  });

  it("is only the one that comes right after: later it is a button pressed again and again", () => {
    expect(isSecondPress(press(2, 1500), 1000, true)).toBe(false);
  });

  it("is any press of a finger that comes so soon, because a finger does not count everywhere", () => {
    expect(isSecondPress(press(1, 1299), 1000, false)).toBe(true);
    expect(isSecondPress(press(1, 1300), 1000, false)).toBe(false);
  });
});

it("a press right after something came by itself was meant for what stood there before, whatever pressed", () => {
  expect(isHasty(press(1, 1299), 1000)).toBe(true);
  expect(isHasty(press(1, 1300), 1000)).toBe(false);
});
