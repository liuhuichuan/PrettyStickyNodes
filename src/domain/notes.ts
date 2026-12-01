import type { AppState, Note } from "../types/models";
import {
  UNDO_WINDOW_MS,
  isUndoAvailable,
  type NoteUndoEntry,
} from "./complete";

export const MAX_NOTE_TITLE_LENGTH = 80;
export const MAX_NOTE_BODY_LENGTH = 50_000;

export type NoteDraft = {
  title: string;
  bodyMarkdown: string;
};

export function isNoteDraftDirty(baseline: NoteDraft, draft: NoteDraft): boolean {
  return (
    baseline.title !== draft.title || baseline.bodyMarkdown !== draft.bodyMarkdown
  );
}

export type NoteValidationError =
  | { reason: "empty" }
  | { reason: "title_too_long"; max: number }
  | { reason: "body_too_long"; max: number };

export function normalizeNoteTitle(title: string): string {
  return title.replace(/^\s+|\s+$/gu, "");
}

export function validateNoteDraft(draft: NoteDraft):
  | { ok: true; value: NoteDraft }
  | { ok: false; error: NoteValidationError } {
  const title = normalizeNoteTitle(draft.title);
  const bodyMarkdown = draft.bodyMarkdown;

  if (Array.from(title).length > MAX_NOTE_TITLE_LENGTH) {
    return {
      ok: false,
      error: { reason: "title_too_long", max: MAX_NOTE_TITLE_LENGTH },
    };
  }

  if (Array.from(bodyMarkdown).length > MAX_NOTE_BODY_LENGTH) {
    return {
      ok: false,
      error: { reason: "body_too_long", max: MAX_NOTE_BODY_LENGTH },
    };
  }

  if (title.length === 0 && bodyMarkdown.trim().length === 0) {
    return { ok: false, error: { reason: "empty" } };
  }

  return {
    ok: true,
    value: {
      title,
      bodyMarkdown,
    },
  };
}

export function stripMarkdown(markdown: string): string {
  return markdown
    .replace(/[`*_>#\-\[\]()!]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function noteSummary(note: Note): { title: string; body: string } {
  return {
    title: note.title || "Untitled note",
    body: stripMarkdown(note.bodyMarkdown) || "No content",
  };
}

export function upsertNoteInActiveList(
  state: AppState,
  draft: NoteDraft,
  noteId?: string,
  nowIso: string = new Date().toISOString(),
):
  | { ok: true; value: { state: AppState; note: Note } }
  | {
      ok: false;
      error:
        | NoteValidationError
        | { reason: "no_active_list" }
        | { reason: "not_found" };
    } {
  const validated = validateNoteDraft(draft);
  if (!validated.ok) {
    return { ok: false, error: validated.error };
  }

  const listIndex = state.lists.findIndex(
    (list) => list.id === state.activeListId && !list.archived,
  );
  if (listIndex < 0) {
    return { ok: false, error: { reason: "no_active_list" } };
  }

  const list = state.lists[listIndex];
  let note: Note;
  let notes: Note[];

  if (noteId) {
    const idx = list.notes.findIndex((entry) => entry.id === noteId);
    if (idx < 0) {
      return { ok: false, error: { reason: "not_found" } };
    }
    note = {
      ...list.notes[idx],
      title: validated.value.title,
      bodyMarkdown: validated.value.bodyMarkdown,
      updatedAt: nowIso,
    };
    notes = list.notes.map((entry, i) => (i === idx ? note : entry));
  } else {
    note = {
      id: crypto.randomUUID(),
      title: validated.value.title,
      bodyMarkdown: validated.value.bodyMarkdown,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    notes = [note, ...list.notes];
  }

  const lists = state.lists.map((entry, i) =>
    i === listIndex
      ? {
          ...entry,
          notes,
          updatedAt: nowIso,
        }
      : entry,
  );

  return {
    ok: true,
    value: {
      state: { ...state, lists },
      note,
    },
  };
}

export type DeleteNoteResult =
  | {
      ok: true;
      value: {
        state: AppState;
        removed: Note;
        undo: NoteUndoEntry;
      };
    }
  | {
      ok: false;
      error: { reason: "no_active_list" } | { reason: "not_found" };
    };

export type RestoreNoteResult =
  | { ok: true; value: { state: AppState } }
  | {
      ok: false;
      error:
        | { reason: "expired" }
        | { reason: "list_missing" }
        | { reason: "already_present" };
    };

export function deleteNoteInActiveList(
  state: AppState,
  noteId: string,
  nowIso: string = new Date().toISOString(),
  nowMs: number = Date.now(),
): DeleteNoteResult {
  const listIndex = state.lists.findIndex(
    (list) => list.id === state.activeListId && !list.archived,
  );
  if (listIndex < 0) {
    return { ok: false, error: { reason: "no_active_list" } };
  }

  const list = state.lists[listIndex];
  const noteIndex = list.notes.findIndex((entry) => entry.id === noteId);
  if (noteIndex < 0) {
    return { ok: false, error: { reason: "not_found" } };
  }

  const removed = list.notes[noteIndex];
  const notes = list.notes.filter((_, index) => index !== noteIndex);
  const lists = state.lists.map((entry, index) =>
    index === listIndex
      ? {
          ...entry,
          notes,
          updatedAt: nowIso,
        }
      : entry,
  );

  return {
    ok: true,
    value: {
      state: { ...state, lists },
      removed,
      undo: {
        listId: list.id,
        kind: "note_delete",
        note: removed,
        index: noteIndex,
        expiresAt: nowMs + UNDO_WINDOW_MS,
      },
    },
  };
}

export function restoreUndoneNote(
  state: AppState,
  undo: NoteUndoEntry,
  nowMs: number = Date.now(),
  nowIso: string = new Date().toISOString(),
): RestoreNoteResult {
  if (!isUndoAvailable(undo, nowMs)) {
    return { ok: false, error: { reason: "expired" } };
  }

  const listIndex = state.lists.findIndex((list) => list.id === undo.listId);
  if (listIndex < 0) {
    return { ok: false, error: { reason: "list_missing" } };
  }

  const list = state.lists[listIndex];
  if (list.notes.some((entry) => entry.id === undo.note.id)) {
    return { ok: false, error: { reason: "already_present" } };
  }

  const notes = [...list.notes];
  const insertAt = Math.min(Math.max(undo.index, 0), notes.length);
  notes.splice(insertAt, 0, {
    ...undo.note,
    updatedAt: nowIso,
  });

  const lists = state.lists.map((entry, index) =>
    index === listIndex
      ? {
          ...entry,
          notes,
          updatedAt: nowIso,
        }
      : entry,
  );

  return {
    ok: true,
    value: {
      state: { ...state, lists },
    },
  };
}
