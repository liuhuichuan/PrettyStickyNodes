import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TodoList } from "../types/models";
import { ArchivedListsPanel } from "./ArchivedListsPanel";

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

describe("BOOT-04 archived lists panel", () => {
  it("lists archived projects and restores on click", async () => {
    const user = userEvent.setup();
    const onRestore = vi.fn();
    render(
      <ArchivedListsPanel
        lists={[
          list({ id: "daily", name: "Daily", kind: "daily" }),
          list({ id: "old", name: "Release", kind: "project", archived: true }),
        ]}
        onRestore={onRestore}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText("Release")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Restore" }));
    expect(onRestore).toHaveBeenCalledWith("old");
  });

  it("shows empty copy when nothing is archived", () => {
    render(
      <ArchivedListsPanel
        lists={[list({ id: "daily", name: "Daily", kind: "daily" })]}
        onRestore={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByText(/no archived lists/i)).toBeInTheDocument();
  });
});
