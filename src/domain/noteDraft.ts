import type { AppState } from "../types/models";
import type { NoteDraft } from "./notes";

export const NOTE_DRAFT_IDLE_MS = 500;
export const NOTE_DRAFT_STORAGE_KEY = "psn.note-draft";

export type NoteRecoveryDraft = {
  listId: string;
  noteId?: string;
  title: string;
  bodyMarkdown: string;
  updatedAt: string;
};

export type NoteDraftStore = {
  load(): NoteRecoveryDraft | null;
  save(draft: NoteRecoveryDraft): void;
  clear(): void;
};

export function createMemoryDraftStore(
  initial: NoteRecoveryDraft | null = null,
): NoteDraftStore {
  let current = initial;
  return {
    load: () => current,
    save: (draft) => {
      current = draft;
    },
    clear: () => {
      current = null;
    },
  };
}

export function createLocalStorageDraftStore(
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem"> = localStorage,
): NoteDraftStore {
  return {
    load: () => {
      const raw = storage.getItem(NOTE_DRAFT_STORAGE_KEY);
      if (!raw) return null;
      try {
        const parsed = JSON.parse(raw) as NoteRecoveryDraft;
        if (
          typeof parsed?.listId !== "string" ||
          typeof parsed?.title !== "string" ||
          typeof parsed?.bodyMarkdown !== "string" ||
          typeof parsed?.updatedAt !== "string"
        ) {
          return null;
        }
        return {
          listId: parsed.listId,
          noteId: typeof parsed.noteId === "string" ? parsed.noteId : undefined,
          title: parsed.title,
          bodyMarkdown: parsed.bodyMarkdown,
          updatedAt: parsed.updatedAt,
        };
      } catch {
        return null;
      }
    },
    save: (draft) => {
      storage.setItem(NOTE_DRAFT_STORAGE_KEY, JSON.stringify(draft));
    },
    clear: () => {
      storage.removeItem(NOTE_DRAFT_STORAGE_KEY);
    },
  };
}

export function toRecoveryDraft(
  listId: string,
  draft: NoteDraft,
  noteId: string | undefined,
  updatedAt: string = new Date().toISOString(),
): NoteRecoveryDraft {
  return {
    listId,
    noteId,
    title: draft.title,
    bodyMarkdown: draft.bodyMarkdown,
    updatedAt,
  };
}

export function resolveRecoveryDraft(
  state: AppState,
  draft: NoteRecoveryDraft | null,
):
  | { ok: true; draft: NoteRecoveryDraft }
  | {
      ok: false;
      reason: "missing" | "missing_list" | "archived" | "empty";
    } {
  if (!draft) {
    return { ok: false, reason: "missing" };
  }

  const list = state.lists.find((entry) => entry.id === draft.listId);
  if (!list) {
    return { ok: false, reason: "missing_list" };
  }
  if (list.archived) {
    return { ok: false, reason: "archived" };
  }

  if (draft.title.trim().length === 0 && draft.bodyMarkdown.trim().length === 0) {
    return { ok: false, reason: "empty" };
  }

  if (draft.noteId && !list.notes.some((note) => note.id === draft.noteId)) {
    // Orphan noteId is still resumable as a new draft on that list.
    return {
      ok: true,
      draft: {
        ...draft,
        noteId: undefined,
      },
    };
  }

  return { ok: true, draft };
}
