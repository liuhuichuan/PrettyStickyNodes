import { describe, expect, it } from "vitest";
import type { AppState, TodoItem, TodoList } from "../types/models";
import {
  UNDO_WINDOW_MS,
  completeTaskInActiveList,
  deleteTaskInActiveList,
  deleteTaskInList,
  isUndoAvailable,
  restoreUndoneTask,
} from "./complete";

function item(partial: Partial<TodoItem> & Pick<TodoItem, "id" | "text" | "order">): TodoItem {
  return {
    completed: false,
    createdAt: "t0",
    updatedAt: "t0",
    ...partial,
  };
}

function list(partial: Partial<TodoList> & Pick<TodoList, "id" | "name" | "kind">): TodoList {
  return {
    archived: false,
    items: [],
    notes: [],
    scrollOffset: 0,
    createdAt: "t0",
    updatedAt: "t0",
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

describe("DEL-02 / DEL-03 delete undo slot shared with complete", () => {
  it("deletes with Task-deleted undo and restores original position", () => {
    const before = state("daily", [
      list({
        id: "daily",
        name: "Daily",
        kind: "daily",
        items: [
          item({ id: "a", text: "A", order: 0 }),
          item({ id: "b", text: "B", order: 1 }),
          item({ id: "c", text: "C", order: 2 }),
        ],
      }),
    ]);

    const deleted = deleteTaskInActiveList(before, "b", "now", 1_000);
    expect(deleted.ok).toBe(true);
    if (!deleted.ok) return;

    expect(deleted.value.undo.kind).toBe("delete");
    expect(deleted.value.state.lists[0].items.map((entry) => entry.id)).toEqual(["a", "c"]);
    expect(deleted.value.state.lists[0].items.map((entry) => entry.order)).toEqual([0, 1]);

    const restored = restoreUndoneTask(deleted.value.state, deleted.value.undo, 1_200, "undo");
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    expect(restored.value.state.lists[0].items.map((entry) => entry.id)).toEqual(["a", "b", "c"]);
  });

  it("replaces complete undo slot when deleting next", () => {
    const before = state("daily", [
      list({
        id: "daily",
        name: "Daily",
        kind: "daily",
        items: [item({ id: "a", text: "A", order: 0 }), item({ id: "b", text: "B", order: 1 })],
      }),
    ]);
    const completed = completeTaskInActiveList(before, "a", "t1", 1_000);
    expect(completed.ok).toBe(true);
    if (!completed.ok) return;

    const deleted = deleteTaskInActiveList(completed.value.state, "b", "t2", 2_000);
    expect(deleted.ok).toBe(true);
    if (!deleted.ok) return;
    expect(deleted.value.undo.kind).toBe("delete");
    expect(deleted.value.undo.item.id).toBe("b");
    expect(isUndoAvailable(completed.value.undo, 2_000 + UNDO_WINDOW_MS)).toBe(false);
  });
});

describe("DEL-05 relative order and list isolation", () => {
  it("keeps other list untouched and preserves relative order", () => {
    const release = [item({ id: "r1", text: "Release", order: 0 })];
    const before = state("daily", [
      list({
        id: "daily",
        name: "Daily",
        kind: "daily",
        items: [
          item({ id: "a", text: "A", order: 0 }),
          item({ id: "b", text: "B", order: 1 }),
          item({ id: "c", text: "C", order: 2 }),
        ],
      }),
      list({ id: "release", name: "Release", kind: "project", items: release }),
    ]);

    const deleted = deleteTaskInList(before, "daily", "a", "now", 5_000);
    expect(deleted.ok).toBe(true);
    if (!deleted.ok) return;
    expect(deleted.value.state.lists[0].items.map((entry) => entry.text)).toEqual(["B", "C"]);
    expect(deleted.value.state.lists[1].items).toEqual(release);
  });
});
