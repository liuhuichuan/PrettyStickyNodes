import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../App.css";
import type { AppState, Note, TodoList } from "../types/models";
import { upsertNoteInActiveList, type NoteDraft } from "../domain/notes";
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

function makeState(notes: Note[] = [], scrollOffset = 0): AppState {
  return {
    schemaVersion: 3,
    window: { width: 520, height: 420 },
    firstRunSortHintDismissed: true,
    launchAtLogin: true,
    activeListId: "daily",
    lists: [
      list({
        id: "daily",
        name: "Daily",
        kind: "daily",
        notes,
        scrollOffset,
      }),
    ],
  };
}

function NoteHarness({
  initialState,
}: {
  initialState: AppState;
}) {
  const [state, setState] = useState(initialState);
  const activeList =
    state.lists.find((entry) => entry.id === state.activeListId) ?? state.lists[0];

  const onSaveNote = (draft: NoteDraft, noteId?: string): Note | null => {
    const result = upsertNoteInActiveList(state, draft, noteId, "now");
    if (!result.ok) return null;
    setState(result.value.state);
    return result.value.note;
  };

  return (
    <StickyWindow
      {...stickyWindowProps(state, {
        state,
        activeList,
        onSaveNote,
        onScrollOffsetChange: (offset) => {
          setState((prev) => ({
            ...prev,
            lists: prev.lists.map((entry) =>
              entry.id === prev.activeListId
                ? { ...entry, scrollOffset: offset }
                : entry,
            ),
          }));
        },
      })}
    />
  );
}

describe("NOTE-01 add type picker opens note editor", () => {
  it("choosing Note shows title and body fields", async () => {
    const user = userEvent.setup();
    render(<NoteHarness initialState={makeState()} />);

    await user.click(screen.getByRole("button", { name: /add to daily/i }));
    await user.click(screen.getByRole("menuitem", { name: "Note" }));

    expect(screen.getByRole("textbox", { name: /note title/i })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: /note body/i })).toBeInTheDocument();
  });
});

describe("NOTE-02 keyboard save and cancel", () => {
  it("Enter inserts newline; Ctrl+Enter saves; Esc cancels", async () => {
    const user = userEvent.setup();
    render(<NoteHarness initialState={makeState()} />);

    await user.click(screen.getByRole("button", { name: /add to daily/i }));
    await user.click(screen.getByRole("menuitem", { name: "Note" }));

    const body = screen.getByRole("textbox", { name: /note body/i });
    await user.type(body, "line1{Enter}line2");
    expect(body).toHaveValue("line1\nline2");

    await user.keyboard("{Control>}{Enter}{/Control}");
    expect(screen.getByRole("heading", { level: 2, name: /untitled note/i })).toBeInTheDocument();
    expect(document.querySelector(".note-reader__body")?.textContent).toBe("line1\nline2");

    await user.click(screen.getByRole("button", { name: /back to list/i }));
    await user.click(screen.getByRole("button", { name: /add to daily/i }));
    await user.click(screen.getByRole("menuitem", { name: "Note" }));
    await user.type(screen.getByRole("textbox", { name: /note title/i }), "Draft");
    await user.keyboard("{Escape}");
    await user.click(
      within(screen.getByRole("dialog", { name: /unsaved note changes/i })).getByRole(
        "button",
        { name: /^discard$/i },
      ),
    );
    expect(screen.getByRole("button", { name: /add to daily/i })).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /note title/i })).not.toBeInTheDocument();
  });

  it("Cancel abandons draft without saving", async () => {
    const user = userEvent.setup();
    render(<NoteHarness initialState={makeState()} />);

    await user.click(screen.getByRole("button", { name: /add to daily/i }));
    await user.click(screen.getByRole("menuitem", { name: "Note" }));
    await user.type(screen.getByRole("textbox", { name: /note title/i }), "Temp");
    await user.click(screen.getByRole("button", { name: /^cancel$/i }));
    await user.click(
      within(screen.getByRole("dialog", { name: /unsaved note changes/i })).getByRole(
        "button",
        { name: /^discard$/i },
      ),
    );

    expect(screen.queryByText("Temp")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /add to daily/i })).toBeInTheDocument();
  });
});

describe("NOTE-03 empty draft blocked", () => {
  it("shows prompt and stays in editor when both fields empty", async () => {
    const user = userEvent.setup();
    render(<NoteHarness initialState={makeState()} />);

    await user.click(screen.getByRole("button", { name: /add to daily/i }));
    await user.click(screen.getByRole("menuitem", { name: "Note" }));
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(/add a title or some text/i);
    expect(screen.getByRole("textbox", { name: /note title/i })).toBeInTheDocument();
  });
});

describe("NOTE-04 note summary opens reader", () => {
  it("shows clamped summary and opens read view on click", async () => {
    const user = userEvent.setup();
    const note: Note = {
      id: "n1",
      title: "Plan",
      bodyMarkdown: "First line\nSecond line\nThird line that should clamp",
      createdAt: "t2",
      updatedAt: "t2",
    };
    render(<NoteHarness initialState={makeState([note])} />);

    const row = screen.getByRole("button", { name: /plan/i });
    expect(within(row).getByRole("heading", { level: 3 })).toHaveTextContent("Plan");
    expect(within(row).getByText(/first line/i)).toBeInTheDocument();

    await user.click(row);
    expect(screen.getByRole("button", { name: /back to list/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Plan" })).toBeInTheDocument();
    expect(screen.getByText(/third line that should clamp/i)).toBeInTheDocument();
  });
});

describe("NOTE-05 back keeps scroll; edit enters editor", () => {
  it("returns to list with preserved offset and Edit opens draft", async () => {
    const user = userEvent.setup();
    const note: Note = {
      id: "n1",
      title: "Plan",
      bodyMarkdown: "Body text",
      createdAt: "t2",
      updatedAt: "t2",
    };
    const onScrollOffsetChange = vi.fn();
    const state = makeState([note], 48);
    const activeList = state.lists[0];

    render(
      <StickyWindow
        {...stickyWindowProps(state, {
          onScrollOffsetChange,
        })}
      />,
    );

    const list = document.querySelector(".task-list") as HTMLElement;
    expect(list.scrollTop).toBe(48);

    await user.click(screen.getByRole("button", { name: /plan/i }));
    await user.click(screen.getByRole("button", { name: /^edit$/i }));

    expect(screen.getByRole("textbox", { name: /note title/i })).toHaveValue("Plan");
    expect(screen.getByRole("textbox", { name: /note body/i })).toHaveValue("Body text");

    await user.click(screen.getByRole("button", { name: /^cancel$/i }));
    expect(screen.getByRole("heading", { level: 2, name: "Plan" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /back to list/i }));

    const restored = document.querySelector(".task-list") as HTMLElement;
    expect(restored.scrollTop).toBe(activeList.scrollOffset);
  });
});
