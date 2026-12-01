import { describe, expect, it } from "vitest";
import type { AppState, Note, TodoList } from "../types/models";
import { UNDO_WINDOW_MS, isUndoAvailable } from "./complete";
import {
  deleteNoteInActiveList,
  restoreUndoneNote,
  upsertNoteInActiveList,
  validateNoteDraft,
  MAX_NOTE_BODY_LENGTH,
  MAX_NOTE_TITLE_LENGTH,
} from "./notes";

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
    firstRunSortHintDismissed: false,
    launchAtLogin: true,
    activeListId,
    lists,
  };
}

const note = (partial: Partial<Note> & Pick<Note, "id" | "title">): Note => ({
  bodyMarkdown: "body",
  createdAt: "t0",
  updatedAt: "t0",
  ...partial,
});

describe("NOTE-10 delete note + undo", () => {
  it("removes note and restores at original index within window", () => {
    const before = state([
      list({
        id: "daily",
        name: "Daily",
        kind: "daily",
        notes: [
          note({ id: "n1", title: "A", createdAt: "t2" }),
          note({ id: "n2", title: "B", createdAt: "t1" }),
          note({ id: "n3", title: "C", createdAt: "t0" }),
        ],
      }),
      list({ id: "rel", name: "Release", kind: "project" }),
    ]);

    const deleted = deleteNoteInActiveList(before, "n2", "now", 1_000);
    expect(deleted.ok).toBe(true);
    if (!deleted.ok) return;
    expect(deleted.value.state.lists[0].notes.map((n) => n.id)).toEqual(["n1", "n3"]);
    expect(deleted.value.state.lists[1].notes).toHaveLength(0);
    expect(deleted.value.undo.kind).toBe("note_delete");
    expect(deleted.value.undo.index).toBe(1);
    expect(deleted.value.undo.expiresAt).toBe(1_000 + UNDO_WINDOW_MS);

    const restored = restoreUndoneNote(
      deleted.value.state,
      deleted.value.undo,
      1_200,
      "undo",
    );
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    expect(restored.value.state.lists[0].notes.map((n) => n.id)).toEqual([
      "n1",
      "n2",
      "n3",
    ]);
    expect(restored.value.state.lists[0].notes[1].title).toBe("B");
  });

  it("rejects undo after window expires", () => {
    const before = state([
      list({
        id: "daily",
        name: "Daily",
        kind: "daily",
        notes: [note({ id: "n1", title: "A" })],
      }),
    ]);
    const deleted = deleteNoteInActiveList(before, "n1", "now", 1_000);
    expect(deleted.ok).toBe(true);
    if (!deleted.ok) return;
    expect(isUndoAvailable(deleted.value.undo, 1_000 + UNDO_WINDOW_MS)).toBe(false);
    const expired = restoreUndoneNote(
      deleted.value.state,
      deleted.value.undo,
      1_000 + UNDO_WINDOW_MS,
    );
    expect(expired.ok).toBe(false);
  });
});

describe("NOTE-11 title/body boundaries", () => {
  it("accepts exact limits and preserves body indent/newlines", () => {
    const body = "  indented\n\tline";
    const ok = validateNoteDraft({
      title: "a".repeat(MAX_NOTE_TITLE_LENGTH),
      bodyMarkdown: body,
    });
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;
    expect(ok.value.bodyMarkdown).toBe(body);

    const upserted = upsertNoteInActiveList(
      state([list({ id: "daily", name: "Daily", kind: "daily" })]),
      { title: "a".repeat(MAX_NOTE_TITLE_LENGTH), bodyMarkdown: body },
      undefined,
      "now",
    );
    expect(upserted.ok).toBe(true);
    if (!upserted.ok) return;
    expect(upserted.value.note.bodyMarkdown).toBe(body);
  });

  it("rejects over-limit without truncating draft", () => {
    const title = "b".repeat(MAX_NOTE_TITLE_LENGTH + 1);
    const longBody = "c".repeat(MAX_NOTE_BODY_LENGTH + 1);
    expect(validateNoteDraft({ title, bodyMarkdown: "x" }).ok).toBe(false);
    expect(validateNoteDraft({ title: "x", bodyMarkdown: longBody }).ok).toBe(false);
    expect(
      validateNoteDraft({
        title: "x",
        bodyMarkdown: "d".repeat(MAX_NOTE_BODY_LENGTH),
      }).ok,
    ).toBe(true);
  });
});
