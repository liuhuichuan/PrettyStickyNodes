import type { AppState, TodoItem } from "../types/models";

export const MAX_TASK_TEXT_LENGTH = 500;

export type AddTaskFailure =
  | { reason: "empty" }
  | { reason: "too_long"; max: number }
  | { reason: "no_active_list" };

export type AddTaskSuccess = {
  state: AppState;
  item: TodoItem;
};

export type AddTaskResult =
  | { ok: true; value: AddTaskSuccess }
  | { ok: false; error: AddTaskFailure };

/** Trim ends; preserve internal whitespace. */
export function normalizeTaskText(text: string): string {
  return text.replace(/^\s+|\s+$/gu, "");
}

export function countUnicodeCodePoints(text: string): number {
  return Array.from(text).length;
}

export function validateTaskText(
  text: string,
): { ok: true; text: string } | { ok: false; error: AddTaskFailure } {
  const normalized = normalizeTaskText(text);
  if (normalized.length === 0) {
    return { ok: false, error: { reason: "empty" } };
  }
  if (countUnicodeCodePoints(normalized) > MAX_TASK_TEXT_LENGTH) {
    return { ok: false, error: { reason: "too_long", max: MAX_TASK_TEXT_LENGTH } };
  }
  return { ok: true, text: normalized };
}

export function appendTaskToActiveList(
  state: AppState,
  rawText: string,
  nowIso: string = new Date().toISOString(),
  id: string = crypto.randomUUID(),
): AddTaskResult {
  const validated = validateTaskText(rawText);
  if (!validated.ok) {
    return { ok: false, error: validated.error };
  }

  const activeIndex = state.lists.findIndex(
    (list) => list.id === state.activeListId && !list.archived,
  );
  if (activeIndex < 0) {
    return { ok: false, error: { reason: "no_active_list" } };
  }

  const active = state.lists[activeIndex];
  const nextOrder =
    active.items.reduce((max, item) => Math.max(max, item.order), -1) + 1;

  const item: TodoItem = {
    id,
    text: validated.text,
    completed: false,
    order: nextOrder,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const lists = state.lists.map((list, index) =>
    index === activeIndex
      ? {
          ...list,
          items: [...list.items, item],
          updatedAt: nowIso,
        }
      : list,
  );

  return {
    ok: true,
    value: {
      state: { ...state, lists },
      item,
    },
  };
}

export type EditCommit =
  | { action: "save"; text: string }
  | { action: "revert" }
  | { action: "reject_too_long"; max: number };

/** Empty/whitespace → revert to original; too long → reject; else save trimmed text. */
export function resolveEditCommit(rawText: string): EditCommit {
  const validated = validateTaskText(rawText);
  if (!validated.ok) {
    if (validated.error.reason === "too_long") {
      return { action: "reject_too_long", max: validated.error.max };
    }
    return { action: "revert" };
  }
  return { action: "save", text: validated.text };
}

export type EditTaskFailure =
  | { reason: "empty" }
  | { reason: "too_long"; max: number }
  | { reason: "no_active_list" }
  | { reason: "not_found" };

export type EditTaskResult =
  | { ok: true; value: { state: AppState; item: TodoItem } }
  | { ok: false; error: EditTaskFailure };

export function updateTaskTextInActiveList(
  state: AppState,
  itemId: string,
  rawText: string,
  nowIso: string = new Date().toISOString(),
): EditTaskResult {
  const commit = resolveEditCommit(rawText);
  if (commit.action === "revert") {
    return { ok: false, error: { reason: "empty" } };
  }
  if (commit.action === "reject_too_long") {
    return { ok: false, error: { reason: "too_long", max: commit.max } };
  }

  const activeIndex = state.lists.findIndex(
    (list) => list.id === state.activeListId && !list.archived,
  );
  if (activeIndex < 0) {
    return { ok: false, error: { reason: "no_active_list" } };
  }

  const active = state.lists[activeIndex];
  const itemIndex = active.items.findIndex((item) => item.id === itemId);
  if (itemIndex < 0) {
    return { ok: false, error: { reason: "not_found" } };
  }

  const previous = active.items[itemIndex];
  if (previous.text === commit.text) {
    return {
      ok: true,
      value: {
        state,
        item: previous,
      },
    };
  }

  const item: TodoItem = {
    ...previous,
    text: commit.text,
    updatedAt: nowIso,
  };

  const items = active.items.map((entry, index) =>
    index === itemIndex ? item : entry,
  );

  const lists = state.lists.map((list, index) =>
    index === activeIndex
      ? {
          ...list,
          items,
          updatedAt: nowIso,
        }
      : list,
  );

  return {
    ok: true,
    value: {
      state: { ...state, lists },
      item,
    },
  };
}
