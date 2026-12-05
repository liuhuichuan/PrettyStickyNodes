import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppState } from "../types/models";
import { StickyWindow } from "./StickyWindow";
import { stickyWindowProps } from "../test/stickyWindowProps";

afterEach(() => {
  cleanup();
});

function baseState(): AppState {
  return {
    schemaVersion: 3,
    window: {
      width: 520,
      height: 420,
      docked: true,
      dockSide: "left",
    },
    firstRunSortHintDismissed: true,
    launchAtLogin: true,
    activeListId: "daily",
    lists: [
      {
        id: "daily",
        name: "Daily",
        kind: "daily",
        archived: false,
        items: [],
        notes: [],
        scrollOffset: 0,
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      },
      {
        id: "proj",
        name: "Ship",
        kind: "project",
        archived: false,
        items: [],
        notes: [],
        scrollOffset: 0,
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      },
    ],
  };
}

describe("StickyWindow dock mode", () => {
  it("shows dock strip instead of full shell when docked", () => {
    render(<StickyWindow {...stickyWindowProps(baseState())} />);
    expect(screen.getByRole("navigation", { name: "Docked lists" })).toBeInTheDocument();
    expect(screen.queryByText("Today’s focus")).not.toBeInTheDocument();
  });

  it("expand from dock calls onExpandFromDock with list id", async () => {
    const user = userEvent.setup();
    const onExpandFromDock = vi.fn();
    render(
      <StickyWindow
        {...stickyWindowProps(baseState(), { onExpandFromDock })}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Ship" }));
    expect(onExpandFromDock).toHaveBeenCalledWith("proj");
  });

  it("shows morph shell while resizing", () => {
    render(
      <StickyWindow {...stickyWindowProps(baseState(), { morphing: true })} />,
    );
    expect(screen.getByLabelText("Resizing note")).toBeInTheDocument();
    expect(
      screen.queryByRole("navigation", { name: "Docked lists" }),
    ).not.toBeInTheDocument();
  });
});
