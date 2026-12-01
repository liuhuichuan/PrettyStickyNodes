import { vi } from "vitest";
import type { ComponentProps } from "react";
import type { AppState, TodoList } from "../types/models";
import type { StickyWindow } from "../components/StickyWindow";

type Props = ComponentProps<typeof StickyWindow>;

export function stickyWindowProps(
  state: AppState,
  overrides: Partial<Props> = {},
): Props {
  const activeList =
    (overrides.activeList as TodoList | undefined) ??
    state.lists.find((list) => list.id === state.activeListId) ??
    state.lists[0];

  return {
    state,
    activeList,
    creating: false,
    renamingListId: null,
    restoringListId: null,
    showArchived: false,
    onSelectList: vi.fn(),
    onStartCreate: vi.fn(),
    onCancelMode: vi.fn(),
    onCreateList: vi.fn(),
    onStartRename: vi.fn(),
    onRenameList: vi.fn(),
    onArchiveList: vi.fn(),
    onDeleteList: vi.fn(),
    onRestoreList: vi.fn(),
    onConfirmRestore: vi.fn(),
    onCloseArchived: vi.fn(),
    onAddTask: vi.fn(),
    onSaveNote: vi.fn().mockReturnValue(null),
    onDeleteNote: vi.fn(),
    onEditTask: vi.fn(),
    onCompleteTask: vi.fn(),
    onDeleteTask: vi.fn(),
    onScrollOffsetChange: vi.fn(),
    onReorderTasks: vi.fn(),
    onDismissSortHint: vi.fn(),
    undoMessage: null,
    onUndo: vi.fn(),
    ...overrides,
  };
}

