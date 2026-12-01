import { describe, expect, it } from "vitest";
import type { AppState, TodoList } from "../types/models";
import { updateListScrollOffset } from "./scroll";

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

describe("SCROLL-04 scroll offset persistence helper", () => {
  it("writes offset only to the target list", () => {
    const before = state([
      list({ id: "daily", name: "Daily", kind: "daily", scrollOffset: 0 }),
      list({ id: "release", name: "Release", kind: "project", scrollOffset: 40 }),
    ]);

    const result = updateListScrollOffset(before, "daily", 120.6);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.state.lists[0].scrollOffset).toBe(121);
    expect(result.value.state.lists[1].scrollOffset).toBe(40);
  });

  it("no-ops when offset unchanged", () => {
    const before = state([list({ id: "daily", name: "Daily", kind: "daily", scrollOffset: 10 })]);
    const result = updateListScrollOffset(before, "daily", 10);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.state).toBe(before);
  });
});
