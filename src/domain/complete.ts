import type { AppState, Note, TodoItem, TodoList } from "../types/models";

export const COMPLETE_FEEDBACK_MS = 250;
export const UNDO_WINDOW_MS = 5000;

export type TaskUndoEntry = {
  listId: string;
  kind: "complete" | "delete";
  item: TodoItem;
  index: number;
  expiresAt: number;
};

export type NoteUndoEntry = {
  listId: string;
  kind: "note_delete";
  note: Note;
  index: number;
  expiresAt: number;
};

export type ListUndoEntry = {
  listId: string;
  kind: "list_delete";
  list: TodoList;
  index: number;
  resumeActive: boolean;
  expiresAt: number;
};

export type UndoEntry = TaskUndoEntry | NoteUndoEntry | ListUndoEntry;

export type MutateFailure =
  | { reason: "no_active_list" }
  | { reason: "not_found" };

export type RemoveTaskResult =
  | {
      ok: true;
      value: {
        state: AppState;
        removed: TodoItem;
        undo: TaskUndoEntry;
      };
    }
  | { ok: false; error: MutateFailure };

export type RestoreFailure =
  | { reason: "expired" }
  | { reason: "list_missing" }
  | { reason: "already_present" };

export type RestoreResult =
  | { ok: true; value: { state: AppState } }
  | { ok: false; error: RestoreFailure };

export function isUndoAvailable(entry: UndoEntry | null | undefined, nowMs: number): boolean {
  return Boolean(entry && nowMs < entry.expiresAt);
}

function renumber(items: TodoItem[], nowIso: string): TodoItem[] {
  return items.map((item, order) =>
    item.order === order
      ? item
      : {
          ...item,
          order,
          updatedAt: nowIso,
        },
  );
}

function removeTaskFromList(
  state: AppState,
  listId: string,
  itemId: string,
  kind: TaskUndoEntry["kind"],
  nowIso: string,
  nowMs: number,
): RemoveTaskResult {
  const listIndex = state.lists.findIndex((list) => list.id === listId);
  if (listIndex < 0) {
    return { ok: false, error: { reason: "no_active_list" } };
  }

  const list = state.lists[listIndex];
  const sorted = [...list.items].sort((a, b) => a.order - b.order);
  const itemIndex = sorted.findIndex((item) => item.id === itemId);
  if (itemIndex < 0) {
    return { ok: false, error: { reason: "not_found" } };
  }

  const target = sorted[itemIndex];
  const removed: TodoItem = {
    ...target,
    completed: kind === "complete" ? true : target.completed,
    updatedAt: nowIso,
  };

  const remaining = renumber(
    sorted.filter((_, index) => index !== itemIndex),
    nowIso,
  );

  const lists = state.lists.map((entry, index) =>
    index === listIndex
      ? {
          ...entry,
          items: remaining,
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
        listId,
        kind,
        item: {
          ...target,
          completed: false,
        },
        index: itemIndex,
        expiresAt: nowMs + UNDO_WINDOW_MS,
      },
    },
  };
}

export function completeTaskInList(
  state: AppState,
  listId: string,
  itemId: string,
  nowIso: string = new Date().toISOString(),
  nowMs: number = Date.now(),
): RemoveTaskResult {
  return removeTaskFromList(state, listId, itemId, "complete", nowIso, nowMs);
}

export function completeTaskInActiveList(
  state: AppState,
  itemId: string,
  nowIso?: string,
  nowMs?: number,
): RemoveTaskResult {
  return completeTaskInList(state, state.activeListId, itemId, nowIso, nowMs);
}

export function deleteTaskInList(
  state: AppState,
  listId: string,
  itemId: string,
  nowIso: string = new Date().toISOString(),
  nowMs: number = Date.now(),
): RemoveTaskResult {
  return removeTaskFromList(state, listId, itemId, "delete", nowIso, nowMs);
}

export function deleteTaskInActiveList(
  state: AppState,
  itemId: string,
  nowIso?: string,
  nowMs?: number,
): RemoveTaskResult {
  return deleteTaskInList(state, state.activeListId, itemId, nowIso, nowMs);
}

export function restoreUndoneTask(
  state: AppState,
  undo: TaskUndoEntry,
  nowMs: number = Date.now(),
  nowIso: string = new Date().toISOString(),
): RestoreResult {
  if (!isUndoAvailable(undo, nowMs)) {
    return { ok: false, error: { reason: "expired" } };
  }

  const listIndex = state.lists.findIndex((list) => list.id === undo.listId);
  if (listIndex < 0) {
    return { ok: false, error: { reason: "list_missing" } };
  }

  const list = state.lists[listIndex];
  if (list.items.some((item) => item.id === undo.item.id)) {
    return { ok: false, error: { reason: "already_present" } };
  }

  const restored: TodoItem = {
    ...undo.item,
    completed: false,
    updatedAt: nowIso,
  };

  const sorted = [...list.items].sort((a, b) => a.order - b.order);
  const insertAt = Math.min(Math.max(undo.index, 0), sorted.length);
  sorted.splice(insertAt, 0, restored);
  const items = renumber(sorted, nowIso);

  const lists = state.lists.map((entry, index) =>
    index === listIndex
      ? {
          ...entry,
          items,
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
