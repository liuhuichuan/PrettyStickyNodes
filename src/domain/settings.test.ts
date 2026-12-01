import { describe, expect, it } from "vitest";
import type { AppState } from "../types/models";
import { setLaunchAtLogin } from "./settings";

const base: AppState = {
  schemaVersion: 3,
  window: { width: 520, height: 420 },
  firstRunSortHintDismissed: false,
  launchAtLogin: true,
  activeListId: "daily",
  lists: [
    {
      id: "daily",
      name: "Daily",
      kind: "daily",
      archived: false,
      items: [],
      notes: [],
      scrollOffset: 0,
      createdAt: "t",
      updatedAt: "t",
    },
  ],
};

describe("BOOT-01 launchAtLogin preference", () => {
  it("toggles launchAtLogin without cloning when unchanged", () => {
    expect(setLaunchAtLogin(base, true)).toBe(base);
    expect(setLaunchAtLogin(base, false).launchAtLogin).toBe(false);
  });
});
