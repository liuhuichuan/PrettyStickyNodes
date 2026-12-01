import { describe, expect, it } from "vitest";
import type { AppState, TodoItem, TodoList } from "../types/models";
import {
  dismissSortHint,
  reorderActiveListItems,
  reorderItemsByIndex,
} from "./reorder";

function item(partial: Partial<TodoItem> & Pick<TodoItem, "id" | "text" | "order">): TodoItem {
  return {
    completed: false,
    createdAt: "t",
    updatedAt: "t",
    ...partial,
  };
}

function list(partial: Partial<TodoList> & Pick<TodoList, "id" | "name" | "kind">): TodoList {
  return {
    archived: false,
    items: [],
    notes: [],
    scrollOffset: 0,
    createdAt: "t",
    updatedAt: "t",
    ...partial,
  };
}

function state(lists: TodoList[], activeListId = lists[0].id): AppState {
  return {
    schemaVersion: 3,
    window: { width: 520, height: 420 },
    firstRunSortHintDismissed: false,
    launchAtLogin: true,
    activeListId,
    lists,
  };
}

describe("SORT-02 reorder renumbers", () => {
  it("moves item and renumbers contiguous orders", () => {
    const items = [
      item({ id: "a", text: "A", order: 0 }),
      item({ id: "b", text: "B", order: 1 }),
      item({ id: "c", text: "C", order: 2 }),
    ];
    const next = reorderItemsByIndex(items, 2, 0, "now");
    expect(next.map((entry) => entry.id)).toEqual(["c", "a", "b"]);
    expect(next.map((entry) => entry.order)).toEqual([0, 1, 2]);
  });
});

describe("SORT-03 / SORT-04 active list only and hint flag", () => {
  it("only mutates active list and dismisses first-run hint", () => {
    const before = state(
      [
        list({
          id: "daily",
          name: "Daily",
          kind: "daily",
          items: [
            item({ id: "a", text: "A", order: 0 }),
            item({ id: "b", text: "B", order: 1 }),
          ],
        }),
        list({
          id: "p1",
          name: "Release",
          kind: "project",
          items: [item({ id: "x", text: "X", order: 0 })],
        }),
      ],
      "daily",
    );

    const result = reorderActiveListItems(before, 0, 1, "now");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.state.lists[0].items.map((entry) => entry.id)).toEqual(["b", "a"]);
    expect(result.value.state.lists[1].items[0].id).toBe("x");
    expect(result.value.state.firstRunSortHintDismissed).toBe(true);
  });

  it("dismissSortHint persists the flag", () => {
    const before = state([list({ id: "daily", name: "Daily", kind: "daily" })]);
    expect(dismissSortHint(before).firstRunSortHintDismissed).toBe(true);
  });
});
