import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../App.css";
import type { AppState, TodoList } from "../types/models";
import { StickyWindow } from "./StickyWindow";

afterEach(() => {
  cleanup();
});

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

function makeState(lists: TodoList[], activeListId = lists[0].id): AppState {
  return {
    schemaVersion: 3,
    window: { width: 520, height: 420 },
    firstRunSortHintDismissed: false,
    launchAtLogin: true,
    activeListId,
    lists,
  };
}

function renderWindow(
  state: AppState,
  overrides: Partial<ComponentProps<typeof StickyWindow>> = {},
) {
  const activeList =
    state.lists.find((entry) => entry.id === state.activeListId) ?? state.lists[0];
  const props = {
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
  render(<StickyWindow {...props} />);
  return props;
}

describe("LIST-A02 / LIST-A06 create mode UI", () => {
  it("hides Add and shows create form with validation", async () => {
    const user = userEvent.setup();
    const state = makeState([list({ id: "daily", name: "Daily", kind: "daily" })]);
    const props = renderWindow(state, { creating: true });

    expect(screen.getByRole("heading", { name: "New list" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /add task/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Create" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/enter a list name/i);
    expect(props.onCreateList).not.toHaveBeenCalled();

    await user.type(screen.getByRole("textbox", { name: /list name/i }), "Release");
    await user.click(screen.getByRole("button", { name: "Create" }));
    expect(props.onCreateList).toHaveBeenCalledWith("Release");
  });
});

describe("LIST-A05 more lists menu", () => {
  it("lists overflow projects under More lists", async () => {
    const user = userEvent.setup();
    const state = makeState([
      list({ id: "daily", name: "Daily", kind: "daily" }),
      list({ id: "a", name: "Alpha", kind: "project" }),
      list({ id: "b", name: "Beta", kind: "project" }),
      list({ id: "c", name: "Charlie", kind: "project" }),
    ]);
    const props = renderWindow(state, {});

    await user.click(screen.getByRole("button", { name: /more lists/i }));
    expect(screen.getByRole("menuitem", { name: "Charlie" })).toBeInTheDocument();
    await user.click(screen.getByRole("menuitem", { name: "Charlie" }));
    expect(props.onSelectList).toHaveBeenCalledWith("c");
  });
});
