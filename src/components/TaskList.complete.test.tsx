import { cleanup, render, screen, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COMPLETE_FEEDBACK_MS, UNDO_WINDOW_MS } from "../domain/complete";
import type { TodoItem } from "../types/models";
import { stickyWindowProps } from "../test/stickyWindowProps";
import { StickyWindow } from "./StickyWindow";
import type { AppState, TodoList } from "../types/models";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const items: TodoItem[] = [
  {
    id: "a",
    text: "Alpha",
    completed: false,
    order: 0,
    createdAt: "t",
    updatedAt: "t",
  },
  {
    id: "b",
    text: "Beta",
    completed: false,
    order: 1,
    createdAt: "t",
    updatedAt: "t",
  },
];

function makeState(listItems: TodoItem[] = items): AppState {
  const daily: TodoList = {
    id: "daily",
    name: "Daily",
    kind: "daily",
    archived: false,
    items: listItems,
    notes: [],
    scrollOffset: 0,
    createdAt: "t",
    updatedAt: "t",
  };
  return {
    schemaVersion: 3,
    window: { width: 520, height: 420 },
    firstRunSortHintDismissed: false,
    launchAtLogin: true,
    activeListId: "daily",
    lists: [daily],
  };
}

describe("DONE-01 / DONE-02 complete feedback and undo bar", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  it("shows feedback then removes and reveals undo for 5s", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    let state = makeState();
    const onCompleteTask = vi.fn((itemId: string) => {
      state = {
        ...state,
        lists: state.lists.map((list) =>
          list.id === "daily"
            ? { ...list, items: list.items.filter((item) => item.id !== itemId) }
            : list,
        ),
      };
    });

    const { rerender } = render(
      <StickyWindow
        {...stickyWindowProps(state, {
          onCompleteTask,
          undoMessage: "Task completed",
        })}
      />,
    );

    await user.click(screen.getByRole("checkbox", { name: /mark alpha complete/i }));
    expect(screen.getByText("Alpha")).toHaveClass("is-complete");

    await act(async () => {
      vi.advanceTimersByTime(COMPLETE_FEEDBACK_MS);
    });
    expect(onCompleteTask).toHaveBeenCalledWith("a");

    rerender(
      <StickyWindow
        {...stickyWindowProps(state, {
          onCompleteTask,
          undoMessage: "Task completed",
        })}
      />,
    );

    expect(screen.queryByText("Alpha")).not.toBeInTheDocument();
    expect(screen.getByText("Task completed")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Undo" })).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(UNDO_WINDOW_MS);
    });
  });
});

describe("DONE-03 undo click", () => {
  it("calls onUndo when Undo is pressed", async () => {
    const user = userEvent.setup();
    const onUndo = vi.fn();
    const state = makeState([items[1]]);
    render(
      <StickyWindow
        {...stickyWindowProps(state, {
          undoMessage: "Task completed",
          onUndo,
        })}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(onUndo).toHaveBeenCalledTimes(1);
  });
});
