import { describe, expect, it } from "vitest";
import {
  collapsedDockBounds,
  detectDockSide,
  dockStripHeightForTabCount,
  expandedBoundsNearDock,
  isWindowDocked,
} from "./dock";

const monitor = { x: 0, y: 0, width: 1920, height: 1080 };

describe("dock edge detect (DOCK-01 / DOCK-07)", () => {
  it("docks when released near left edge", () => {
    expect(
      detectDockSide({ x: 20, y: 200, width: 520, height: 420 }, monitor),
    ).toBe("left");
  });

  it("docks when released near right edge", () => {
    expect(
      detectDockSide({ x: 1920 - 520 - 40, y: 100, width: 520, height: 420 }, monitor),
    ).toBe("right");
  });

  it("does not dock in the middle", () => {
    expect(
      detectDockSide({ x: 700, y: 200, width: 520, height: 420 }, monitor),
    ).toBeNull();
  });

  it("does not dock for top/bottom proximity alone", () => {
    expect(
      detectDockSide({ x: 700, y: 2, width: 520, height: 420 }, monitor),
    ).toBeNull();
    expect(
      detectDockSide({ x: 700, y: 1080 - 420 - 2, width: 520, height: 420 }, monitor),
    ).toBeNull();
  });
});

describe("dock geometry", () => {
  it("collapses to a left strip", () => {
    const bounds = collapsedDockBounds("left", monitor, 420);
    expect(bounds.x).toBe(0);
    expect(bounds.width).toBe(72);
    expect(bounds.height).toBe(420);
  });

  it("collapses to a right strip", () => {
    const bounds = collapsedDockBounds("right", monitor, 420);
    expect(bounds.x).toBe(1920 - 72);
    expect(bounds.width).toBe(72);
  });

  it("expands near the docked side", () => {
    const left = expandedBoundsNearDock("left", monitor, {
      width: 520,
      height: 420,
      y: 100,
    });
    expect(left.x).toBe(8);
    expect(left.width).toBe(520);

    const right = expandedBoundsNearDock("right", monitor, {
      width: 520,
      height: 420,
      y: 100,
    });
    expect(right.x).toBe(1920 - 520 - 8);
  });
});

describe("dock persistence helpers (DOCK-05)", () => {
  it("requires both docked flag and side", () => {
    expect(isWindowDocked({ docked: true, dockSide: "left" })).toBe(true);
    expect(isWindowDocked({ docked: true, dockSide: "right" })).toBe(true);
    expect(isWindowDocked({ docked: true })).toBe(false);
    expect(isWindowDocked({ docked: false, dockSide: "left" })).toBe(false);
  });
});

describe("dock strip height for all tabs", () => {
  it("grows with tab count so every list can fit", () => {
    expect(dockStripHeightForTabCount(1)).toBeLessThan(dockStripHeightForTabCount(3));
    expect(dockStripHeightForTabCount(5)).toBe(36 + 5 * 56 + 4 * 6);
  });
});
