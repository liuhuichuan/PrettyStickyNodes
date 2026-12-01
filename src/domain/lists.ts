import type { AppState, TodoList } from "../types/models";
import { UNDO_WINDOW_MS, type ListUndoEntry } from "./complete";

export const MAX_LIST_NAME_LENGTH = 32;

export type ListNameFailure =
  | { reason: "empty" }
  | { reason: "too_long"; max: number }
  | { reason: "duplicate" };

export type ListNameResult =
  | { ok: true; name: string }
  | { ok: false; error: ListNameFailure };

export function normalizeListName(name: string): string {
  return name.replace(/^\s+|\s+$/gu, "");
}

export function countUnicodeCodePoints(text: string): number {
  return Array.from(text).length;
}

export function validateListName(
  rawName: string,
  lists: TodoList[],
  options: { excludeListId?: string } = {},
): ListNameResult {
  const name = normalizeListName(rawName);
  if (name.length === 0) {
    return { ok: false, error: { reason: "empty" } };
  }
  if (countUnicodeCodePoints(name) > MAX_LIST_NAME_LENGTH) {
    return { ok: false, error: { reason: "too_long", max: MAX_LIST_NAME_LENGTH } };
  }

  const needle = name.toLocaleLowerCase();
  const conflict = lists.some(
    (list) =>
      !list.archived &&
      list.id !== options.excludeListId &&
      normalizeListName(list.name).toLocaleLowerCase() === needle,
  );
  if (conflict) {
    return { ok: false, error: { reason: "duplicate" } };
  }

  return { ok: true, name };
}

export function activeLists(lists: TodoList[]): TodoList[] {
  return lists.filter((list) => !list.archived);
}

export function archivedLists(lists: TodoList[]): TodoList[] {
  return lists.filter((list) => list.archived);
}

/** At most `max` tabs; always include Daily and the active list when possible. */
export function pickVisibleTabs(
  lists: TodoList[],
  activeListId: string,
  max = 3,
): TodoList[] {
  const active = activeLists(lists);
  if (active.length <= max) {
    return active;
  }

  const daily = active.find((list) => list.kind === "daily");
  const current = active.find((list) => list.id === activeListId);
  const picked: TodoList[] = [];

  if (daily) {
    picked.push(daily);
  }
  if (current && !picked.some((list) => list.id === current.id)) {
    picked.push(current);
  }

  for (const list of active) {
    if (picked.length >= max) {
      break;
    }
    if (!picked.some((entry) => entry.id === list.id)) {
      picked.push(list);
    }
  }

  return picked;
}

export function createProjectList(
  state: AppState,
  rawName: string,
  nowIso: string = new Date().toISOString(),
  id: string = crypto.randomUUID(),
):
  | { ok: true; value: { state: AppState; list: TodoList } }
  | { ok: false; error: ListNameFailure } {
  const validated = validateListName(rawName, state.lists);
  if (!validated.ok) {
    return { ok: false, error: validated.error };
  }

  const list: TodoList = {
    id,
    name: validated.name,
    kind: "project",
    archived: false,
    items: [],
    notes: [],
    scrollOffset: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return {
    ok: true,
    value: {
      list,
      state: {
        ...state,
        activeListId: list.id,
        lists: [...state.lists, list],
      },
    },
  };
}

export function renameProjectList(
  state: AppState,
  listId: string,
  rawName: string,
  nowIso: string = new Date().toISOString(),
):
  | { ok: true; value: { state: AppState } }
  | {
      ok: false;
      error: ListNameFailure | { reason: "not_found" } | { reason: "daily_forbidden" };
    } {
  const index = state.lists.findIndex((list) => list.id === listId);
  if (index < 0) {
    return { ok: false, error: { reason: "not_found" } };
  }
  const target = state.lists[index];
  if (target.kind === "daily") {
    return { ok: false, error: { reason: "daily_forbidden" } };
  }

  const validated = validateListName(rawName, state.lists, { excludeListId: listId });
  if (!validated.ok) {
    return { ok: false, error: validated.error };
  }

  const lists = state.lists.map((list, i) =>
    i === index
      ? {
          ...list,
          name: validated.name,
          updatedAt: nowIso,
        }
      : list,
  );

  return { ok: true, value: { state: { ...state, lists } } };
}

export function archiveProjectList(
  state: AppState,
  listId: string,
  nowIso: string = new Date().toISOString(),
):
  | { ok: true; value: { state: AppState } }
  | { ok: false; error: { reason: "not_found" } | { reason: "daily_forbidden" } } {
  const index = state.lists.findIndex((list) => list.id === listId);
  if (index < 0) {
    return { ok: false, error: { reason: "not_found" } };
  }
  const target = state.lists[index];
  if (target.kind === "daily") {
    return { ok: false, error: { reason: "daily_forbidden" } };
  }

  const lists = state.lists.map((list, i) =>
    i === index
      ? {
          ...list,
          archived: true,
          updatedAt: nowIso,
        }
      : list,
  );

  const daily = lists.find((list) => list.kind === "daily" && !list.archived);
  const activeListId =
    state.activeListId === listId ? (daily?.id ?? state.activeListId) : state.activeListId;

  return {
    ok: true,
    value: {
      state: {
        ...state,
        lists,
        activeListId,
      },
    },
  };
}

export function deleteProjectList(
  state: AppState,
  listId: string,
  nowMs: number = Date.now(),
):
  | {
      ok: true;
      value: {
        state: AppState;
        removed: TodoList;
        undo: ListUndoEntry;
      };
    }
  | { ok: false; error: { reason: "not_found" } | { reason: "daily_forbidden" } } {
  const index = state.lists.findIndex((list) => list.id === listId);
  if (index < 0) {
    return { ok: false, error: { reason: "not_found" } };
  }
  const target = state.lists[index];
  if (target.kind === "daily") {
    return { ok: false, error: { reason: "daily_forbidden" } };
  }

  const lists = state.lists.filter((list) => list.id !== listId);
  const daily = lists.find((list) => list.kind === "daily" && !list.archived);
  const wasActive = state.activeListId === listId;
  const activeListId = wasActive ? (daily?.id ?? state.activeListId) : state.activeListId;

  return {
    ok: true,
    value: {
      removed: target,
      undo: {
        listId: activeListId,
        kind: "list_delete",
        list: target,
        index,
        resumeActive: wasActive,
        expiresAt: nowMs + UNDO_WINDOW_MS,
      },
      state: {
        ...state,
        lists,
        activeListId,
      },
    },
  };
}

export function restoreUndoneList(
  state: AppState,
  undo: ListUndoEntry,
  nowMs: number = Date.now(),
  nowIso: string = new Date().toISOString(),
):
  | { ok: true; value: { state: AppState } }
  | {
      ok: false;
      error: { reason: "expired" } | { reason: "already_present" };
    } {
  if (nowMs >= undo.expiresAt) {
    return { ok: false, error: { reason: "expired" } };
  }
  if (state.lists.some((list) => list.id === undo.list.id)) {
    return { ok: false, error: { reason: "already_present" } };
  }

  const lists = [...state.lists];
  const insertAt = Math.min(Math.max(undo.index, 0), lists.length);
  lists.splice(insertAt, 0, {
    ...undo.list,
    updatedAt: nowIso,
  });

  return {
    ok: true,
    value: {
      state: {
        ...state,
        lists,
        activeListId: undo.resumeActive ? undo.list.id : state.activeListId,
      },
    },
  };
}

export function restoreArchivedList(
  state: AppState,
  listId: string,
  rawName?: string,
  nowIso: string = new Date().toISOString(),
):
  | { ok: true; value: { state: AppState } }
  | {
      ok: false;
      error:
        | ListNameFailure
        | { reason: "not_found" }
        | { reason: "not_archived" };
    } {
  const index = state.lists.findIndex((list) => list.id === listId);
  if (index < 0) {
    return { ok: false, error: { reason: "not_found" } };
  }
  const target = state.lists[index];
  if (!target.archived) {
    return { ok: false, error: { reason: "not_archived" } };
  }

  const nameSource = rawName ?? target.name;
  const validated = validateListName(nameSource, state.lists, { excludeListId: listId });
  if (!validated.ok) {
    return { ok: false, error: validated.error };
  }

  const lists = state.lists.map((list, i) =>
    i === index
      ? {
          ...list,
          archived: false,
          name: validated.name,
          updatedAt: nowIso,
        }
      : list,
  );

  return {
    ok: true,
    value: {
      state: {
        ...state,
        lists,
        activeListId: listId,
      },
    },
  };
}
