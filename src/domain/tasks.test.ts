import { describe, expect, it } from "vitest";
import type { AppState, TodoList } from "../types/models";
import {
  MAX_TASK_TEXT_LENGTH,
  appendTaskToActiveList,
  normalizeTaskText,
  validateTaskText,
} from "./tasks";

function list(partial: Partial<TodoList> & Pick<TodoList, "id" | "name" | "kind">): TodoList {
  return {
    archived: false,
    items: [],
    notes: [],
    scrollOffset: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...partial,
  };
}

function state(activeListId: string, lists: TodoList[]): AppState {
  return {
    schemaVersion: 3,
    window: { width: 520, height: 420 },
    firstRunSortHintDismissed: false,
    launchAtLogin: true,
    activeListId,
    lists,
  };
}

describe("ADD-02 append non-empty task", () => {
  it("appends trimmed text to active list end and bumps order", () => {
    const daily = list({
      id: "daily",
      name: "Daily",
      kind: "daily",
      items: [
        {
          id: "a",
          text: "First",
          completed: false,
          order: 0,
          createdAt: "t",
          updatedAt: "t",
        },
      ],
    });
    const before = state("daily", [daily]);
    const result = appendTaskToActiveList(before, "  Ship it  ", "now", "new-id");

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value.item).toMatchObject({
      id: "new-id",
      text: "Ship it",
      order: 1,
      completed: false,
    });
    expect(result.value.state.lists[0].items.map((i) => i.text)).toEqual([
      "First",
      "Ship it",
    ]);
  });
});

describe("ADD-03 empty submit rejected", () => {
  it("rejects whitespace-only text without mutating state", () => {
    const before = state("daily", [list({ id: "daily", name: "Daily", kind: "daily" })]);
    const result = appendTaskToActiveList(before, "   \n\t  ");
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.reason).toBe("empty");
  });
});

describe("ADD-04 normalize helpers for cancel path", () => {
  it("normalizeTaskText only trims ends", () => {
    expect(normalizeTaskText("  keep  middle  ")).toBe("keep  middle");
  });
});

describe("ADD-05 max length 500 code points", () => {
  it("rejects text longer than 500 unicode code points", () => {
    const tooLong = "😀".repeat(MAX_TASK_TEXT_LENGTH + 1);
    const result = validateTaskText(tooLong);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.reason).toBe("too_long");
  });

  it("accepts exactly 500 code points", () => {
    const ok = "你".repeat(MAX_TASK_TEXT_LENGTH);
    const result = validateTaskText(ok);
    expect(result.ok).toBe(true);
  });
});

describe("ADD-06 list isolation", () => {
  it("only mutates the active list", () => {
    const daily = list({ id: "daily", name: "Daily", kind: "daily" });
    const release = list({
      id: "release",
      name: "Release",
      kind: "project",
      items: [
        {
          id: "keep",
          text: "Untouched",
          completed: false,
          order: 0,
          createdAt: "t",
          updatedAt: "t",
        },
      ],
    });
    const before = state("daily", [daily, release]);
    const result = appendTaskToActiveList(before, "Only daily", "now", "x");

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.state.lists[0].items).toHaveLength(1);
    expect(result.value.state.lists[1].items).toEqual(release.items);
  });
});
