import { describe, expect, it, vi } from "vitest";
import type { AppState, TodoList } from "../types/models";
import {
  NOTE_DRAFT_IDLE_MS,
  createMemoryDraftStore,
  resolveRecoveryDraft,
  toRecoveryDraft,
} from "./noteDraft";

function list(
  partial: Partial<TodoList> & Pick<TodoList, "id" | "name" | "kind">,
): TodoList {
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
    firstRunSortHintDismissed: true,
    launchAtLogin: true,
    activeListId,
    lists,
  };
}

describe("NOTE-15 draft store", () => {
  it("saves independently and clears on demand", () => {
    expect(NOTE_DRAFT_IDLE_MS).toBe(500);
    const store = createMemoryDraftStore();
    const draft = toRecoveryDraft(
      "daily",
      { title: "T", bodyMarkdown: "Body" },
      "n1",
      "now",
    );
    store.save(draft);
    expect(store.load()).toEqual(draft);
    store.clear();
    expect(store.load()).toBeNull();
  });
});

describe("NOTE-16 recovery resolution", () => {
  it("accepts drafts for existing non-archived lists only", () => {
    const app = state([
      list({ id: "daily", name: "Daily", kind: "daily" }),
      list({
        id: "rel",
        name: "Release",
        kind: "project",
        archived: true,
        notes: [{ id: "n1", title: "A", bodyMarkdown: "b", createdAt: "t", updatedAt: "t" }],
      }),
    ]);

    expect(
      resolveRecoveryDraft(app, {
        listId: "daily",
        title: "Hi",
        bodyMarkdown: "",
        updatedAt: "now",
      }).ok,
    ).toBe(true);

    expect(
      resolveRecoveryDraft(app, {
        listId: "missing",
        title: "Hi",
        bodyMarkdown: "x",
        updatedAt: "now",
      }),
    ).toEqual({ ok: false, reason: "missing_list" });

    expect(
      resolveRecoveryDraft(app, {
        listId: "rel",
        title: "Hi",
        bodyMarkdown: "x",
        updatedAt: "now",
      }),
    ).toEqual({ ok: false, reason: "archived" });

    const orphan = resolveRecoveryDraft(app, {
      listId: "daily",
      noteId: "gone",
      title: "Hi",
      bodyMarkdown: "x",
      updatedAt: "now",
    });
    expect(orphan.ok).toBe(true);
    if (!orphan.ok) return;
    expect(orphan.draft.noteId).toBeUndefined();
  });

  it("does not invent a Daily fallback for bad ownership", () => {
    const spy = vi.fn();
    const app = state([list({ id: "daily", name: "Daily", kind: "daily" })]);
    const result = resolveRecoveryDraft(app, {
      listId: "ghost",
      title: "Nope",
      bodyMarkdown: "x",
      updatedAt: "now",
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe("missing_list");
    expect(spy).not.toHaveBeenCalled();
  });
});
