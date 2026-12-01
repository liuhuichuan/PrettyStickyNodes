import { describe, expect, it } from "vitest";
import type { AppState, TodoList } from "../types/models";
import { resolveEditCommit, updateTaskTextInActiveList } from "./tasks";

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

const item = {
  id: "task-1",
  text: "Original",
  completed: false,
  order: 0,
  createdAt: "t0",
  updatedAt: "t0",
};

describe("EDIT-02 save non-empty", () => {
  it("updates trimmed text on active list item", () => {
    const before = state("daily", [
      list({ id: "daily", name: "Daily", kind: "daily", items: [item] }),
    ]);
    const result = updateTaskTextInActiveList(before, "task-1", "  Edited  ", "now");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.item.text).toBe("Edited");
    expect(result.value.item.updatedAt).toBe("now");
    expect(result.value.state.lists[0].items[0].text).toBe("Edited");
  });
});

describe("EDIT-03 / EDIT-04 empty reverts", () => {
  it("resolveEditCommit maps whitespace to revert", () => {
    expect(resolveEditCommit("   ")).toEqual({ action: "revert" });
  });

  it("updateTaskTextInActiveList rejects empty without changing other fields", () => {
    const before = state("daily", [
      list({ id: "daily", name: "Daily", kind: "daily", items: [item] }),
    ]);
    const result = updateTaskTextInActiveList(before, "task-1", "\t  ");
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.reason).toBe("empty");
  });
});

describe("EDIT-06 list isolation", () => {
  it("does not mutate inactive list items", () => {
    const releaseItem = {
      id: "other",
      text: "Stay",
      completed: false,
      order: 0,
      createdAt: "t",
      updatedAt: "t",
    };
    const before = state("daily", [
      list({ id: "daily", name: "Daily", kind: "daily", items: [item] }),
      list({ id: "release", name: "Release", kind: "project", items: [releaseItem] }),
    ]);
    const result = updateTaskTextInActiveList(before, "task-1", "Daily only", "now");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.state.lists[1].items[0]).toEqual(releaseItem);
  });
});
