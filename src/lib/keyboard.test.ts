import { describe, expect, it } from "vitest";

import { keyboardIsOpen, keyboardOver, type View } from "./keyboard";

const PHONE: View = { page: 844, seen: 844, seenTop: 0, scale: 1 };

describe("a phone’s keyboard", () => {
  it("lies over the page on iOS", () => {
    const typing = { ...PHONE, seen: 508 };
    expect(keyboardOver(typing)).toBe(336);
    expect(keyboardIsOpen(typing, 844)).toBe(true);
    // The part that is seen has moved down to the field.
    expect(keyboardOver({ ...typing, seenTop: 100 })).toBe(236);
  });

  it("makes the page shorter on Android, and lies over none of it", () => {
    const typing = { ...PHONE, page: 530, seen: 530 };
    expect(keyboardOver(typing)).toBe(0);
    expect(keyboardIsOpen(typing, 844)).toBe(true);
  });

  it("is not a browser bar that slides away", () => {
    expect(keyboardIsOpen({ ...PHONE, page: 760, seen: 760 }, 844)).toBe(false);
    expect(keyboardOver({ ...PHONE, seen: 790 })).toBe(0);
  });

  it("is not a page someone has zoomed into", () => {
    expect(keyboardOver({ ...PHONE, seen: 422, scale: 2 })).toBe(0);
  });
});
