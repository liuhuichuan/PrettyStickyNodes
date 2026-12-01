import { describe, expect, it } from "vitest";
import { clampMenuPosition } from "./menuPosition";

describe("MENU-01 clamp near right/bottom edges", () => {
  it("pulls menu left/up so it stays inside the viewport", () => {
    expect(
      clampMenuPosition(
        { x: 480, y: 380 },
        { width: 140, height: 90 },
        { width: 520, height: 420 },
      ),
    ).toEqual({ x: 372, y: 322 });
  });

  it("keeps already-visible menus unchanged", () => {
    expect(
      clampMenuPosition(
        { x: 40, y: 60 },
        { width: 120, height: 80 },
        { width: 520, height: 420 },
      ),
    ).toEqual({ x: 40, y: 60 });
  });
});
