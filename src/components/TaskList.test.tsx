import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TodoItem } from "../types/models";
import { TaskList } from "./TaskList";

afterEach(() => {
  cleanup();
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

const listProps = {
  listId: "daily",
  scrollOffset: 0,
  onScrollOffsetChange: vi.fn(),
  onReorderTasks: vi.fn(),
};

describe("EDIT-01 double-click to edit", () => {
  it("opens inline editor for the clicked row only", async () => {
    const user = userEvent.setup();
    render(
      <TaskList
        {...listProps}
        items={items}
        notes={[]}
        onEditTask={vi.fn()}
        onCompleteTask={vi.fn()}
        onDeleteTask={vi.fn()}
      />,
    );

    await user.dblClick(screen.getByText("Alpha"));
    expect(screen.getByRole("textbox", { name: /edit task/i })).toHaveValue("Alpha");
    expect(screen.getByText("Beta")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /mark alpha/i })).toBeInTheDocument();
  });
});

describe("EDIT-03 Esc restores original", () => {
  it("does not call onEditTask and leaves edit mode", async () => {
    const user = userEvent.setup();
    const onEditTask = vi.fn();
    render(
      <TaskList
        {...listProps}
        items={items}
        notes={[]}
        onEditTask={onEditTask}
        onCompleteTask={vi.fn()}
        onDeleteTask={vi.fn()}
      />,
    );

    await user.dblClick(screen.getByText("Alpha"));
    const input = screen.getByRole("textbox", { name: /edit task/i });
    await user.clear(input);
    await user.type(input, "Changed{Escape}");

    expect(onEditTask).not.toHaveBeenCalled();
    expect(screen.getByText("Alpha")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /edit task/i })).not.toBeInTheDocument();
  });
});

describe("EDIT-05 blur commits or reverts", () => {
  it("saves non-empty text on blur", async () => {
    const user = userEvent.setup();
    const onEditTask = vi.fn();
    render(
      <div>
        <TaskList
          {...listProps}
          items={items}
          notes={[]}
          onEditTask={onEditTask}
          onCompleteTask={vi.fn()}
          onDeleteTask={vi.fn()}
        />
        <button type="button">outside</button>
      </div>,
    );

    await user.dblClick(screen.getByText("Alpha"));
    const input = screen.getByRole("textbox", { name: /edit task/i });
    await user.clear(input);
    await user.type(input, "Saved");
    await user.click(screen.getByRole("button", { name: "outside" }));

    expect(onEditTask).toHaveBeenCalledWith("a", "Saved");
  });

  it("reverts empty text on blur without calling onEditTask", async () => {
    const user = userEvent.setup();
    const onEditTask = vi.fn();
    render(
      <div>
        <TaskList
          {...listProps}
          items={items}
          notes={[]}
          onEditTask={onEditTask}
          onCompleteTask={vi.fn()}
          onDeleteTask={vi.fn()}
        />
        <button type="button">outside</button>
      </div>,
    );

    await user.dblClick(screen.getByText("Alpha"));
    const input = screen.getByRole("textbox", { name: /edit task/i });
    await user.clear(input);
    await user.click(screen.getByRole("button", { name: "outside" }));

    expect(onEditTask).not.toHaveBeenCalled();
    expect(screen.getByText("Alpha")).toBeInTheDocument();
  });
});
