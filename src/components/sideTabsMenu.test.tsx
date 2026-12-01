import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../App.css";
import type { TodoList } from "../types/models";
import { SideTabs } from "./SideTabs";

afterEach(() => {
  cleanup();
});

function project(id: string, name: string): TodoList {
  return {
    id,
    name,
    kind: "project",
    archived: false,
    items: [],
    notes: [],
    scrollOffset: 0,
    createdAt: "t",
    updatedAt: "t",
  };
}

describe("MENU-02 side tab context menu stays in viewport", () => {
  it("clamps Rename/Archive menu away from the right edge", () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 400 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 360 });
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
      function (this: HTMLElement) {
        if (this.getAttribute("role") === "menu") {
          return {
            x: 0,
            y: 0,
            top: 0,
            left: 0,
            bottom: 84,
            right: 140,
            width: 140,
            height: 84,
            toJSON() {
              return {};
            },
          };
        }
        return {
          x: 0,
          y: 0,
          top: 0,
          left: 0,
          bottom: 0,
          right: 0,
          width: 0,
          height: 0,
          toJSON() {
            return {};
          },
        };
      },
    );

    render(
      <SideTabs
        lists={[
          {
            id: "daily",
            name: "Daily",
            kind: "daily",
            archived: false,
            items: [],
            notes: [],
            scrollOffset: 0,
            createdAt: "t",
            updatedAt: "t",
          },
          project("rel", "Release"),
        ]}
        activeListId="rel"
        creating={false}
        onSelect={vi.fn()}
        onStartCreate={vi.fn()}
        onRename={vi.fn()}
        onArchive={vi.fn()}
        onDelete={vi.fn()}
        onRestore={vi.fn()}
      />,
    );

    const tab = screen.getByRole("button", { name: /release/i });
    fireEvent.contextMenu(tab, { clientX: 390, clientY: 120 });

    const menu = screen.getByRole("menu", { name: /list actions/i });
    expect(screen.getByRole("menuitem", { name: /rename/i })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /archive/i })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /delete/i })).toBeInTheDocument();

    const left = Number.parseFloat(menu.style.left || "0");
    expect(left).toBe(252);
    expect(left + 140).toBeLessThanOrEqual(window.innerWidth - 8);
  });
});

describe("LIST-DEL-04 side tab delete action", () => {
  it("calls onDelete from the tab context menu", async () => {
    const onDelete = vi.fn();
    render(
      <SideTabs
        lists={[
          {
            id: "daily",
            name: "Daily",
            kind: "daily",
            archived: false,
            items: [],
            notes: [],
            scrollOffset: 0,
            createdAt: "t",
            updatedAt: "t",
          },
          project("rel", "Release"),
        ]}
        activeListId="rel"
        creating={false}
        onSelect={vi.fn()}
        onStartCreate={vi.fn()}
        onRename={vi.fn()}
        onArchive={vi.fn()}
        onDelete={onDelete}
        onRestore={vi.fn()}
      />,
    );

    fireEvent.contextMenu(screen.getByRole("button", { name: /release/i }), {
      clientX: 40,
      clientY: 80,
    });
    fireEvent.click(screen.getByRole("menuitem", { name: /^delete$/i }));
    expect(onDelete).toHaveBeenCalledWith("rel");
  });
});

