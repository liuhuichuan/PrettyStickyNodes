import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TodoItem } from "../types/models";
import { stickyWindowProps } from "../test/stickyWindowProps";
import { StickyWindow } from "./StickyWindow";
import { TaskList } from "./TaskList";
import type { AppState, TodoList } from "../types/models";

afterEach(() => {
  cleanup();
});

const items: TodoItem[] = [
  { id: "a", text: "Alpha", completed: false, order: 0, createdAt: "t", updatedAt: "t" },
  { id: "b", text: "Beta", completed: false, order: 1, createdAt: "t", updatedAt: "t" },
  { id: "c", text: "Charlie", completed: false, order: 2, createdAt: "t", updatedAt: "t" },
];

describe("SORT-01 handle visible and drag commit", () => {
  it("exposes reorder handles and commits on pointer up", () => {
    const onReorderTasks = vi.fn();
    const onDragStateChange = vi.fn();
    render(
      <TaskList
        listId="daily"
        items={items}
        notes={[]}
        scrollOffset={0}
        onEditTask={vi.fn()}
        onCompleteTask={vi.fn()}
        onDeleteTask={vi.fn()}
        onScrollOffsetChange={vi.fn()}
        onReorderTasks={onReorderTasks}
        onDragStateChange={onDragStateChange}
      />,
    );

    const handle = screen.getByRole("button", { name: /reorder alpha/i });
    fireEvent.pointerDown(handle, { pointerId: 1, button: 0 });
    expect(onDragStateChange).toHaveBeenCalledWith(true);

    const beta = screen.getByRole("article", { name: /task beta/i });
    const rect = { top: 100, height: 40, bottom: 140, left: 0, right: 100, width: 100, x: 0, y: 100, toJSON() {} };
    vi.spyOn(beta, "getBoundingClientRect").mockReturnValue(rect as DOMRect);
    // Force section query to use mocked rows via pointermove on window
    fireEvent.pointerMove(window, { pointerId: 1, clientY: 105 });
    fireEvent.pointerUp(window, { pointerId: 1 });

    expect(onReorderTasks).toHaveBeenCalled();
    expect(onDragStateChange).toHaveBeenCalledWith(false);
  });

  it("Esc cancels drag without reordering", () => {
    const onReorderTasks = vi.fn();
    render(
      <TaskList
        listId="daily"
        items={items}
        notes={[]}
        scrollOffset={0}
        onEditTask={vi.fn()}
        onCompleteTask={vi.fn()}
        onDeleteTask={vi.fn()}
        onScrollOffsetChange={vi.fn()}
        onReorderTasks={onReorderTasks}
      />,
    );

    fireEvent.pointerDown(screen.getByRole("button", { name: /reorder beta/i }), {
      pointerId: 7,
      button: 0,
    });
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.pointerUp(window, { pointerId: 7 });
    expect(onReorderTasks).not.toHaveBeenCalled();
  });
});

describe("SORT-03 first-run hint", () => {
  it("shows hint and dismisses with Got it", async () => {
    const user = userEvent.setup();
    const onDismissSortHint = vi.fn();
    const daily: TodoList = {
      id: "daily",
      name: "Daily",
      kind: "daily",
      archived: false,
      items,
      notes: [],
      scrollOffset: 0,
      createdAt: "t",
      updatedAt: "t",
    };
    const state: AppState = {
      schemaVersion: 3,
      window: { width: 520, height: 420 },
      firstRunSortHintDismissed: false,
      launchAtLogin: true,
      activeListId: "daily",
      lists: [daily],
    };

    render(
      <StickyWindow
        {...stickyWindowProps(state, {
          onDismissSortHint,
        })}
      />,
    );

    expect(screen.getByText(/drag tasks to reorder/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /got it/i }));
    expect(onDismissSortHint).toHaveBeenCalled();
  });
});
