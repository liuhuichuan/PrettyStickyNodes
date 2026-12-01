import { describe, expect, it } from "vitest";
import type { AppState, TodoList } from "../types/models";
import {
  MAX_NOTE_BODY_LENGTH,
  MAX_NOTE_TITLE_LENGTH,
  noteSummary,
  upsertNoteInActiveList,
  validateNoteDraft,
} from "./notes";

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

describe("NOTE-03 validation", () => {
  it("rejects empty and length overflow", () => {
    expect(validateNoteDraft({ title: "", bodyMarkdown: "   " }).ok).toBe(false);
    expect(
      validateNoteDraft({
        title: "a".repeat(MAX_NOTE_TITLE_LENGTH + 1),
        bodyMarkdown: "x",
      }).ok,
    ).toBe(false);
    expect(
      validateNoteDraft({
        title: "x",
        bodyMarkdown: "a".repeat(MAX_NOTE_BODY_LENGTH + 1),
      }).ok,
    ).toBe(false);
  });

  it("accepts title-only or body-only note", () => {
    expect(validateNoteDraft({ title: "Title", bodyMarkdown: "" }).ok).toBe(true);
    expect(validateNoteDraft({ title: "", bodyMarkdown: "Body" }).ok).toBe(true);
  });
});

describe("NOTE-06 upsert in active list", () => {
  it("creates note at top of active list only", () => {
    const before = state([
      list({ id: "daily", name: "Daily", kind: "daily" }),
      list({ id: "rel", name: "Release", kind: "project" }),
    ]);

    const result = upsertNoteInActiveList(before, {
      title: "Plan",
      bodyMarkdown: "- A\n- B",
    }, undefined, "now");

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.state.lists[0].notes).toHaveLength(1);
    expect(result.value.state.lists[1].notes).toHaveLength(0);
    expect(result.value.state.lists[0].notes[0].title).toBe("Plan");
  });

  it("updates existing note by id", () => {
    const before = state([
      list({
        id: "daily",
        name: "Daily",
        kind: "daily",
        notes: [
          {
            id: "n1",
            title: "Old",
            bodyMarkdown: "old",
            createdAt: "t0",
            updatedAt: "t0",
          },
        ],
      }),
    ]);

    const result = upsertNoteInActiveList(
      before,
      { title: "New", bodyMarkdown: "body" },
      "n1",
      "now",
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.state.lists[0].notes[0].title).toBe("New");
    expect(result.value.state.lists[0].notes[0].updatedAt).toBe("now");
  });
});

describe("NOTE-04 summary", () => {
  it("summarizes markdown into plain preview", () => {
    const s = noteSummary({
      id: "n",
      title: "",
      bodyMarkdown: "# Hello **world**",
      createdAt: "t",
      updatedAt: "t",
    });
    expect(s.title).toBe("Untitled note");
    expect(s.body).toBe("Hello world");
  });
});
