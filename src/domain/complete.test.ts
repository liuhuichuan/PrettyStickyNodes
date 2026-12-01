import { describe, expect, it } from "vitest";
import type { AppState, TodoItem, TodoList } from "../types/models";
import {
  UNDO_WINDOW_MS,
  completeTaskInActiveList,
  completeTaskInList,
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

describe("DONE-03 / DONE-06 complete and undo restore", () => {
  it("removes task and restores original order when undoing", () => {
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

    const completed = completeTaskInActiveList(before, "b", "now", 1_000);
    expect(completed.ok).toBe(true);
    if (!completed.ok) return;

    expect(completed.value.state.lists[0].items.map((entry) => entry.id)).toEqual(["a", "c"]);
    expect(completed.value.undo.item).toMatchObject({
      id: "b",
      text: "B",
      order: 1,
      completed: false,
    });
    expect(completed.value.undo.expiresAt).toBe(1_000 + UNDO_WINDOW_MS);

    const restored = restoreUndoneTask(completed.value.state, completed.value.undo, 1_500, "undo");
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    expect(restored.value.state.lists[0].items.map((entry) => entry.id)).toEqual(["a", "b", "c"]);
    expect(restored.value.state.lists[0].items[1]).toMatchObject({
      id: "b",
      completed: false,
      order: 1,
    });
  });
});

describe("DONE-04 expiry and slot replacement", () => {
  it("rejects undo after window and replaces slot on next complete", () => {
    const before = state("daily", [
      list({
        id: "daily",
        name: "Daily",
        kind: "daily",
        items: [item({ id: "a", text: "A", order: 0 }), item({ id: "b", text: "B", order: 1 })],
      }),
    ]);

    const first = completeTaskInActiveList(before, "a", "t1", 1_000);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(isUndoAvailable(first.value.undo, 1_000 + UNDO_WINDOW_MS)).toBe(false);

    const expired = restoreUndoneTask(
      first.value.state,
      first.value.undo,
      1_000 + UNDO_WINDOW_MS,
    );
    expect(expired.ok).toBe(false);
    if (expired.ok) return;
    expect(expired.error.reason).toBe("expired");

    const second = completeTaskInActiveList(first.value.state, "b", "t2", 2_000);
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.value.undo.item.id).toBe("b");
    expect(second.value.undo.expiresAt).toBe(2_000 + UNDO_WINDOW_MS);
  });
});

describe("DONE-05 list isolation", () => {
  it("completing daily does not change project list; undo restores only source list", () => {
    const releaseItems = [item({ id: "r1", text: "Release", order: 0 })];
    const before = state("daily", [
      list({
        id: "daily",
        name: "Daily",
        kind: "daily",
        items: [item({ id: "d1", text: "Daily task", order: 0 })],
      }),
      list({ id: "release", name: "Release", kind: "project", items: releaseItems }),
    ]);

    const completed = completeTaskInList(before, "daily", "d1", "now", 5_000);
    expect(completed.ok).toBe(true);
    if (!completed.ok) return;
    expect(completed.value.state.lists[1].items).toEqual(releaseItems);

    const restored = restoreUndoneTask(completed.value.state, completed.value.undo, 5_100);
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    expect(restored.value.state.lists[0].items[0].id).toBe("d1");
    expect(restored.value.state.lists[1].items).toEqual(releaseItems);
  });
});
