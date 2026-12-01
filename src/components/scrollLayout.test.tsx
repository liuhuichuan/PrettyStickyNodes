import { cleanup, fireEvent, render, screen, act } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../App.css";
import type { AppState, TodoItem, TodoList } from "../types/models";
import { stickyWindowProps } from "../test/stickyWindowProps";
import { StickyWindow } from "./StickyWindow";
import { TaskList } from "./TaskList";

afterEach(() => {
  cleanup();
});

function makeItems(count: number): TodoItem[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `t${index}`,
    text: `Task ${index + 1}`,
    completed: false,
    order: index,
    createdAt: "t",
    updatedAt: "t",
  }));
}

function makeState(items: TodoItem[], scrollOffset = 0): AppState {
  const daily: TodoList = {
    id: "daily",
    name: "Daily",
    kind: "daily",
    archived: false,
    items,
    notes: [],
    scrollOffset,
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

describe("SCROLL-01 / SCROLL-03 layout chrome and empty state", () => {
  it("keeps title and add outside the scroll region; shows empty copy", () => {
    const state = makeState([]);
    render(<StickyWindow {...stickyWindowProps(state)} />);

    const title = screen.getByRole("heading", { name: /today/i });
    const add = screen.getByRole("button", { name: /add to daily/i });
    const empty = screen.getByText(/no tasks yet/i);
    const list = document.querySelector(".task-list");

    expect(list).not.toBeNull();
    expect(list?.contains(title)).toBe(false);
    expect(list?.contains(add)).toBe(false);
    expect(list?.contains(empty)).toBe(true);
    expect(getComputedStyle(list as Element).overflow).toMatch(/auto|scroll/);
  });
});

describe("SCROLL-02 / SCROLL-04 list scrolling", () => {
  it("restores scrollOffset and reports changes after scroll", () => {
    vi.useFakeTimers();
    const onScrollOffsetChange = vi.fn();
    const items = makeItems(30);

    const { rerender } = render(
      <div style={{ height: 120 }}>
        <TaskList
          listId="daily"
          items={items}
          notes={[]}
          scrollOffset={48}
          onEditTask={vi.fn()}
          onCompleteTask={vi.fn()}
          onDeleteTask={vi.fn()}
          onScrollOffsetChange={onScrollOffsetChange}
          onReorderTasks={vi.fn()}
        />
      </div>,
    );

    const list = document.querySelector(".task-list") as HTMLDivElement;
    Object.defineProperty(list, "clientHeight", { configurable: true, value: 100 });
    Object.defineProperty(list, "scrollHeight", { configurable: true, value: 800 });
    expect(list.scrollTop).toBe(48);

    fireEvent.scroll(list, { target: { scrollTop: 180 } });
    act(() => {
      vi.advanceTimersByTime(160);
    });
    expect(onScrollOffsetChange).toHaveBeenCalledWith(180);

    rerender(
      <div style={{ height: 120 }}>
        <TaskList
          listId="release"
          items={items}
          notes={[]}
          scrollOffset={12}
          onEditTask={vi.fn()}
          onCompleteTask={vi.fn()}
          onDeleteTask={vi.fn()}
          onScrollOffsetChange={onScrollOffsetChange}
          onReorderTasks={vi.fn()}
        />
      </div>,
    );
    expect((document.querySelector(".task-list") as HTMLDivElement).scrollTop).toBe(12);
    vi.useRealTimers();
  });
});

