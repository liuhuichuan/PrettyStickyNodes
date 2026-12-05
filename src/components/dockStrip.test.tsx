import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TodoList } from "../types/models";
import { DockStrip } from "./DockStrip";

afterEach(() => {
  cleanup();
});

function list(partial: Partial<TodoList> & Pick<TodoList, "id" | "name">): TodoList {
  return {
    kind: "project",
    archived: false,
    items: [],
    notes: [],
    scrollOffset: 0,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    ...partial,
  };
}

describe("DockStrip (DOCK-02 / DOCK-03)", () => {
  it("renders all unarchived list names and marks active", () => {
    render(
      <DockStrip
        side="left"
        lists={[
          list({ id: "daily", name: "Daily", kind: "daily" }),
          list({ id: "a", name: "Alpha Project" }),
          list({ id: "b", name: "Beta" }),
        ]}
        activeListId="a"
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByRole("navigation", { name: "Docked lists" })).toHaveClass(
      "dock-strip--left",
    );
    expect(screen.getByRole("button", { name: "Daily" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Alpha Project" })).toHaveClass(
      "is-active",
    );
    expect(screen.getByRole("button", { name: "Alpha Project" })).toHaveAttribute(
      "title",
      "Alpha Project",
    );
    expect(screen.queryByRole("button", { name: "Open note" })).not.toBeInTheDocument();
  });

  it("clicking a tab expands via onSelect", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <DockStrip
        side="right"
        lists={[
          list({ id: "daily", name: "Daily", kind: "daily" }),
          list({ id: "b", name: "Beta" }),
        ]}
        activeListId="daily"
        onSelect={onSelect}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Beta" }));
    expect(onSelect).toHaveBeenCalledWith("b");
  });

  it("renders every unarchived list tab (not capped at 3)", () => {
    render(
      <DockStrip
        side="left"
        lists={[
          list({ id: "daily", name: "Daily", kind: "daily" }),
          list({ id: "a", name: "Alpha" }),
          list({ id: "b", name: "Beta" }),
          list({ id: "c", name: "Gamma" }),
          list({ id: "d", name: "Delta" }),
        ]}
        activeListId="daily"
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "Daily" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Alpha" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Beta" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Gamma" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delta" })).toBeInTheDocument();
  });
});
