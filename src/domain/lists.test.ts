import { describe, expect, it } from "vitest";
import type { AppState, TodoList } from "../types/models";
import { UNDO_WINDOW_MS } from "./complete";
import {
  MAX_LIST_NAME_LENGTH,
  archiveProjectList,
  createProjectList,
  deleteProjectList,
  pickVisibleTabs,
  renameProjectList,
  restoreArchivedList,
  restoreUndoneList,
  validateListName,
} from "./lists";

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

function state(lists: TodoList[], activeListId = lists[0]?.id ?? ""): AppState {
  return {
    schemaVersion: 3,
    window: { width: 520, height: 420 },
    firstRunSortHintDismissed: false,
    launchAtLogin: true,
    activeListId,
    lists,
  };
}

describe("LIST-A01 / LIST-A02 name validation and create", () => {
  it("creates project list and switches active id", () => {
    const before = state([list({ id: "daily", name: "Daily", kind: "daily" })]);
    const result = createProjectList(before, "  Release  ", "now", "p1");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.list.name).toBe("Release");
    expect(result.value.state.activeListId).toBe("p1");
    expect(result.value.state.lists).toHaveLength(2);
  });

  it("rejects empty, too long, and duplicate names", () => {
    const lists = [
      list({ id: "daily", name: "Daily", kind: "daily" }),
      list({ id: "p1", name: "Release", kind: "project" }),
    ];
    expect(validateListName("   ", lists).ok).toBe(false);
    expect(validateListName("x".repeat(MAX_LIST_NAME_LENGTH + 1), lists).ok).toBe(false);
    expect(validateListName("release", lists).ok).toBe(false);
    expect(validateListName("Ops", lists).ok).toBe(true);
  });
});

describe("LIST-A03 / LIST-A04 rename archive restore", () => {
  it("forbids renaming or archiving Daily", () => {
    const before = state([list({ id: "daily", name: "Daily", kind: "daily" })]);
    expect(renameProjectList(before, "daily", "Nope").ok).toBe(false);
    expect(archiveProjectList(before, "daily").ok).toBe(false);
  });

  it("archives active project back to Daily and restores with items", () => {
    const project = list({
      id: "p1",
      name: "Release",
      kind: "project",
      items: [
        {
          id: "t1",
          text: "Ship",
          completed: false,
          order: 0,
          createdAt: "t",
          updatedAt: "t",
        },
      ],
    });
    const before = state(
      [list({ id: "daily", name: "Daily", kind: "daily" }), project],
      "p1",
    );

    const archived = archiveProjectList(before, "p1", "now");
    expect(archived.ok).toBe(true);
    if (!archived.ok) return;
    expect(archived.value.state.activeListId).toBe("daily");
    expect(archived.value.state.lists[1].archived).toBe(true);
    expect(archived.value.state.lists[1].items).toHaveLength(1);

    const restored = restoreArchivedList(archived.value.state, "p1");
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    expect(restored.value.state.activeListId).toBe("p1");
    expect(restored.value.state.lists[1].archived).toBe(false);
    expect(restored.value.state.lists[1].items[0].text).toBe("Ship");
  });

  it("restore with conflicting name requires a new name", () => {
    const before = state([
      list({ id: "daily", name: "Daily", kind: "daily" }),
      list({ id: "live", name: "Release", kind: "project" }),
      list({ id: "old", name: "Release", kind: "project", archived: true }),
    ]);
    const conflict = restoreArchivedList(before, "old");
    expect(conflict.ok).toBe(false);
    const ok = restoreArchivedList(before, "old", "Release 2");
    expect(ok.ok).toBe(true);
  });
});

describe("LIST-DEL-01 / LIST-DEL-02 / LIST-DEL-03 delete project list", () => {
  it("forbids deleting Daily and removes project with contents", () => {
    const before = state(
      [
        list({ id: "daily", name: "Daily", kind: "daily" }),
        list({
          id: "p1",
          name: "Release",
          kind: "project",
          items: [
            {
              id: "t1",
              text: "Ship",
              completed: false,
              order: 0,
              createdAt: "t",
              updatedAt: "t",
            },
          ],
          notes: [
            {
              id: "n1",
              title: "Plan",
              bodyMarkdown: "body",
              createdAt: "t",
              updatedAt: "t",
            },
          ],
        }),
      ],
      "p1",
    );

    expect(deleteProjectList(before, "daily").ok).toBe(false);

    const deleted = deleteProjectList(before, "p1", 1_000);
    expect(deleted.ok).toBe(true);
    if (!deleted.ok) return;
    expect(deleted.value.state.lists.map((entry) => entry.id)).toEqual(["daily"]);
    expect(deleted.value.state.activeListId).toBe("daily");
    expect(deleted.value.removed.notes).toHaveLength(1);
    expect(deleted.value.undo.kind).toBe("list_delete");
    expect(deleted.value.undo.resumeActive).toBe(true);
    expect(deleted.value.undo.expiresAt).toBe(1_000 + UNDO_WINDOW_MS);

    const restored = restoreUndoneList(
      deleted.value.state,
      deleted.value.undo,
      1_200,
      "undo",
    );
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    expect(restored.value.state.activeListId).toBe("p1");
    expect(restored.value.state.lists[1].items[0].text).toBe("Ship");
    expect(restored.value.state.lists[1].notes[0].title).toBe("Plan");
  });

  it("rejects undo after window expires", () => {
    const before = state([
      list({ id: "daily", name: "Daily", kind: "daily" }),
      list({ id: "p1", name: "Release", kind: "project" }),
    ]);
    const deleted = deleteProjectList(before, "p1", 1_000);
    expect(deleted.ok).toBe(true);
    if (!deleted.ok) return;
    const expired = restoreUndoneList(
      deleted.value.state,
      deleted.value.undo,
      1_000 + UNDO_WINDOW_MS,
    );
    expect(expired.ok).toBe(false);
  });
});

describe("LIST-A05 visible tabs", () => {
  it("keeps active list visible when more than 3 active lists exist", () => {
    const lists = [
      list({ id: "daily", name: "Daily", kind: "daily" }),
      list({ id: "a", name: "A", kind: "project" }),
      list({ id: "b", name: "B", kind: "project" }),
      list({ id: "c", name: "C", kind: "project" }),
    ];
    const visible = pickVisibleTabs(lists, "c", 3);
    expect(visible).toHaveLength(3);
    expect(visible.some((entry) => entry.id === "daily")).toBe(true);
    expect(visible.some((entry) => entry.id === "c")).toBe(true);
  });
});
