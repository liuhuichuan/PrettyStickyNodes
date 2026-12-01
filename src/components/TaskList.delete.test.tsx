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

function renderList(onDeleteTask = vi.fn(), onEditTask = vi.fn()) {
  render(
    <TaskList
      listId="daily"
      scrollOffset={0}
      items={items}
      notes={[]}
      onEditTask={onEditTask}
      onCompleteTask={vi.fn()}
      onDeleteTask={onDeleteTask}
      onScrollOffsetChange={vi.fn()}
      onReorderTasks={vi.fn()}
    />,
  );
  return { onDeleteTask, onEditTask };
}

describe("DEL-01 delete via keyboard and context menu", () => {
  it("Delete key on focused row removes the task", async () => {
    const user = userEvent.setup();
    const { onDeleteTask } = renderList();

    screen.getByRole("article", { name: /task alpha/i }).focus();
    await user.keyboard("{Delete}");
    expect(onDeleteTask).toHaveBeenCalledWith("a");
  });

  it("context menu Delete removes the task", async () => {
    const user = userEvent.setup();
    const { onDeleteTask } = renderList();

    await user.pointer({
      keys: "[MouseRight]",
      target: screen.getByText("Beta"),
    });
    await user.click(screen.getByRole("menuitem", { name: "Delete" }));
    expect(onDeleteTask).toHaveBeenCalledWith("b");
  });
});

describe("DEL-04 delete while editing exits editor first", () => {
  it("clears editor and deletes without leaving a textbox", async () => {
    const user = userEvent.setup();
    const { onDeleteTask, onEditTask } = renderList();

    await user.dblClick(screen.getByText("Alpha"));
    const input = screen.getByRole("textbox", { name: /edit task/i });
    await user.type(input, " draft");

    await user.pointer({
      keys: "[MouseRight]",
      target: input,
    });
    await user.click(screen.getByRole("menuitem", { name: "Delete" }));

    expect(onDeleteTask).toHaveBeenCalledWith("a");
    expect(onEditTask).not.toHaveBeenCalled();
    expect(screen.queryByRole("textbox", { name: /edit task/i })).not.toBeInTheDocument();
  });
});
