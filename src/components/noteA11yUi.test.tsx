import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../App.css";
import type { AppState, Note, TodoList } from "../types/models";
import { stickyWindowProps } from "../test/stickyWindowProps";
import { StickyWindow } from "./StickyWindow";

afterEach(() => {
  cleanup();
});

function list(
  partial: Partial<TodoList> & Pick<TodoList, "id" | "name" | "kind">,
): TodoList {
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

function makeState(notes: Note[]): AppState {
  return {
    schemaVersion: 3,
    window: { width: 520, height: 420 },
    firstRunSortHintDismissed: true,
    launchAtLogin: true,
    activeListId: "daily",
    lists: [list({ id: "daily", name: "Daily", kind: "daily", notes })],
  };
}

const sampleNote: Note = {
  id: "n1",
  title: "Plan",
  bodyMarkdown: "Body",
  createdAt: "t",
  updatedAt: "t",
};

describe("NOTE-17 keyboard note flow", () => {
  it("opens, edits, previews, and returns with keyboard controls", async () => {
    const user = userEvent.setup();
    const onSaveNote = vi.fn().mockImplementation((draft, noteId) => ({
      ...sampleNote,
      id: noteId ?? "n1",
      title: draft.title,
      bodyMarkdown: draft.bodyMarkdown,
    }));

    render(
      <StickyWindow
        {...stickyWindowProps(makeState([sampleNote]), {
          onSaveNote,
        })}
      />,
    );

    const summary = screen.getByRole("button", { name: /^plan$/i });
    summary.focus();
    expect(summary).toHaveFocus();
    await user.keyboard("{Enter}");

    expect(screen.getByRole("button", { name: /back to list/i })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: /^edit$/i }));
    expect(screen.getByRole("textbox", { name: /note title/i })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: /^preview$/i }));
    expect(screen.getByRole("button", { name: /back to edit/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /back to edit/i }));
    expect(screen.getByRole("textbox", { name: /note body/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^cancel$/i }));
    expect(screen.getByRole("button", { name: /back to list/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^delete$/i })).toBeInTheDocument();
  });
});

describe("NOTE-18 focus returns to summary", () => {
  it("focuses the original note row after Back to list", async () => {
    const user = userEvent.setup();
    render(
      <StickyWindow {...stickyWindowProps(makeState([sampleNote]))} />,
    );

    await user.click(screen.getByRole("button", { name: /^plan$/i }));
    await user.click(screen.getByRole("button", { name: /back to list/i }));

    expect(screen.getByRole("button", { name: /^plan$/i })).toHaveFocus();
  });
});

describe("NOTE-19 layout chrome stays outside body scroll", () => {
  it("keeps reader/editor actions outside the scrolling body", async () => {
    const user = userEvent.setup();
    render(
      <StickyWindow {...stickyWindowProps(makeState([sampleNote]))} />,
    );

    await user.click(screen.getByRole("button", { name: /^plan$/i }));
    const readerActions = document.querySelector(".note-reader__actions");
    const readerBody = document.querySelector(".note-reader__body");
    expect(readerActions).not.toBeNull();
    expect(readerBody).not.toBeNull();
    expect(readerBody?.contains(readerActions)).toBe(false);

    const actionsStyle = getComputedStyle(readerActions as Element);
    const bodyStyle = getComputedStyle(readerBody as Element);
    expect(actionsStyle.flexShrink).toBe("0");
    expect(bodyStyle.minHeight).toBe("0px");
    expect(bodyStyle.userSelect).toBe("text");
    const title = document.querySelector(".note-reader h2");
    expect(getComputedStyle(title as Element).userSelect).toBe("text");

    await user.click(screen.getByRole("button", { name: /^edit$/i }));
    const editorActions = document.querySelector(".note-editor__actions");
    const editorBody = document.querySelector(".note-editor__body");
    expect(editorBody?.contains(editorActions)).toBe(false);
    expect(getComputedStyle(editorActions as Element).flexShrink).toBe("0");
    expect(getComputedStyle(editorBody as Element).minHeight).not.toBe("");
  });
});

describe("NOTE-20 IME does not save", () => {
  it("ignores Ctrl+Enter while composing", async () => {
    const user = userEvent.setup();
    const onSaveNote = vi.fn().mockReturnValue(sampleNote);
    render(
      <StickyWindow
        {...stickyWindowProps(makeState([sampleNote]), {
          onSaveNote,
        })}
      />,
    );

    await user.click(screen.getByRole("button", { name: /^plan$/i }));
    await user.click(screen.getByRole("button", { name: /^edit$/i }));
    const body = screen.getByRole("textbox", { name: /note body/i });
    await user.clear(body);
    await user.type(body, "draft");

    fireEvent.keyDown(body, {
      key: "Enter",
      code: "Enter",
      ctrlKey: true,
      keyCode: 229,
      isComposing: true,
    });
    expect(onSaveNote).not.toHaveBeenCalled();

    await user.keyboard("{Control>}{Enter}{/Control}");
    expect(onSaveNote).toHaveBeenCalledTimes(1);
  });
});
