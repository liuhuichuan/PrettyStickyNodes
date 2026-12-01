import type { AppState, TodoItem } from "../types/models";

export function moveItem<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items;
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function renumberOrders(items: TodoItem[], nowIso: string): TodoItem[] {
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

export function reorderItemsByIndex(
  items: TodoItem[],
  fromIndex: number,
  toIndex: number,
  nowIso: string = new Date().toISOString(),
): TodoItem[] {
  const sorted = [...items].sort((a, b) => a.order - b.order);
  return renumberOrders(moveItem(sorted, fromIndex, toIndex), nowIso);
}

export type ReorderFailure =
  | { reason: "no_active_list" }
  | { reason: "invalid_index" };

export type ReorderResult =
  | { ok: true; value: { state: AppState } }
  | { ok: false; error: ReorderFailure };

export function reorderActiveListItems(
  state: AppState,
  fromIndex: number,
  toIndex: number,
  nowIso: string = new Date().toISOString(),
): ReorderResult {
  const listIndex = state.lists.findIndex(
    (list) => list.id === state.activeListId && !list.archived,
  );
  if (listIndex < 0) {
    return { ok: false, error: { reason: "no_active_list" } };
  }

  const list = state.lists[listIndex];
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= list.items.length ||
    toIndex >= list.items.length
  ) {
    return { ok: false, error: { reason: "invalid_index" } };
  }

  if (fromIndex === toIndex) {
    return { ok: true, value: { state } };
  }

  const items = reorderItemsByIndex(list.items, fromIndex, toIndex, nowIso);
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
      state: {
        ...state,
        lists,
        firstRunSortHintDismissed: true,
      },
    },
  };
}

export function dismissSortHint(state: AppState): AppState {
  if (state.firstRunSortHintDismissed) {
    return state;
  }
  return {
    ...state,
    firstRunSortHintDismissed: true,
  };
}
