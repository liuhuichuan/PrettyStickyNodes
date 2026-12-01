import type { AppState } from "../types/models";

export type ScrollUpdateResult =
  | { ok: true; value: { state: AppState } }
  | { ok: false; error: { reason: "list_missing" } };

export function updateListScrollOffset(
  state: AppState,
  listId: string,
  scrollOffset: number,
): ScrollUpdateResult {
  const listIndex = state.lists.findIndex((list) => list.id === listId);
  if (listIndex < 0) {
    return { ok: false, error: { reason: "list_missing" } };
  }

  const clamped = Math.max(0, Math.round(scrollOffset));
  const current = state.lists[listIndex];
  if (current.scrollOffset === clamped) {
    return { ok: true, value: { state } };
  }

  const lists = state.lists.map((list, index) =>
    index === listIndex
      ? {
          ...list,
          scrollOffset: clamped,
        }
      : list,
  );

  return {
    ok: true,
    value: {
      state: { ...state, lists },
    },
  };
}
