import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../App.css";
import type { AppState, Note, TodoList } from "../types/models";
import {
  deleteNoteInActiveList,
  restoreUndoneNote,
  upsertNoteInActiveList,
  type NoteDraft,
} from "../domain/notes";
import type { UndoEntry } from "../domain/complete";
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

function makeState(lists: TodoList[], activeListId = lists[0].id): AppState {
  return {
    schemaVersion: 3,
    window: { width: 520, height: 420 },
    firstRunSortHintDismissed: true,
    launchAtLogin: true,
    activeListId,
    lists,
  };
}

function Harness({
  initialState,
}: {
  initialState: AppState;
}) {
  const [state, setState] = useState(initialState);
  const [undo, setUndo] = useState<UndoEntry | undefined>();
  const activeList =
    state.lists.find((entry) => entry.id === state.activeListId) ?? state.lists[0];

  const onSaveNote = (draft: NoteDraft, noteId?: string): Note | null => {
    const result = upsertNoteInActiveList(state, draft, noteId, "now");
    if (!result.ok) return null;
    setState(result.value.state);
    return result.value.note;
  };

  const onDeleteNote = (noteId: string) => {
    const result = deleteNoteInActiveList(state, noteId, "now", Date.now());
    if (!result.ok) return;
    setState(result.value.state);
    setUndo(result.value.undo);
  };

  const onUndo = () => {
    if (!undo || undo.kind !== "note_delete") return;
    const result = restoreUndoneNote(state, undo, Date.now(), "undo");
    if (!result.ok) {
      setUndo(undefined);
      return;
    }
    setState(result.value.state);
    setUndo(undefined);
  };

  return (
    <StickyWindow
      {...stickyWindowProps(state, {
        state,
        activeList,
        onSaveNote,
        onDeleteNote,
        onSelectList: (listId) => {
          setState((prev) => ({ ...prev, activeListId: listId }));
        },
        undoMessage: undo ? "Note deleted" : null,
        onUndo,
      })}
    />
  );
}

describe("NOTE-07 preview does not save", () => {
  it("Preview shows draft and Back to edit keeps text without calling save", async () => {
    const user = userEvent.setup();
    const onSaveNote = vi.fn().mockReturnValue(null);
    const note: Note = {
      id: "n1",
      title: "Plan",
      bodyMarkdown: "Original",
      createdAt: "t",
      updatedAt: "t",
    };
    const state = makeState([
      list({ id: "daily", name: "Daily", kind: "daily", notes: [note] }),
    ]);

    render(
      <StickyWindow
        {...stickyWindowProps(state, {
          onSaveNote,
        })}
      />,
    );

    await user.click(screen.getByRole("button", { name: /plan/i }));
    await user.click(screen.getByRole("button", { name: /^edit$/i }));
    await user.clear(screen.getByRole("textbox", { name: /note body/i }));
    await user.type(screen.getByRole("textbox", { name: /note body/i }), "Draft body");
    await user.click(screen.getByRole("button", { name: /^preview$/i }));

    expect(onSaveNote).not.toHaveBeenCalled();
    expect(screen.getByText(/draft body/i)).toBeInTheDocument();
    expect(getComputedStyle(document.querySelector(".note-editor__preview") as Element).userSelect).toBe(
      "text",
    );

    await user.click(screen.getByRole("button", { name: /back to edit/i }));
    expect(screen.getByRole("textbox", { name: /note body/i })).toHaveValue("Draft body");
    expect(onSaveNote).not.toHaveBeenCalled();
  });
});

describe("NOTE-08 dirty cancel confirm", () => {
  it("Cancel with edits asks Save / Discard / Cancel", async () => {
    const user = userEvent.setup();
    render(
      <Harness
        initialState={makeState([
          list({ id: "daily", name: "Daily", kind: "daily" }),
        ])}
      />,
    );

    await user.click(screen.getByRole("button", { name: /add to daily/i }));
    await user.click(screen.getByRole("menuitem", { name: "Note" }));
    await user.type(screen.getByRole("textbox", { name: /note title/i }), "Temp");
    await user.click(screen.getByRole("button", { name: /^cancel$/i }));

    const dirtyDialog = screen.getByRole("dialog", { name: /unsaved note changes/i });
    expect(within(dirtyDialog).getByRole("button", { name: /^save$/i })).toBeInTheDocument();
    expect(within(dirtyDialog).getByRole("button", { name: /^discard$/i })).toBeInTheDocument();
    expect(within(dirtyDialog).getByRole("button", { name: /^cancel$/i })).toBeInTheDocument();

    await user.click(within(dirtyDialog).getByRole("button", { name: /^discard$/i }));
    expect(screen.getByRole("button", { name: /add to daily/i })).toBeInTheDocument();
    expect(screen.queryByText("Temp")).not.toBeInTheDocument();
  });

  it("dialog Cancel keeps editor; Save persists", async () => {
    const user = userEvent.setup();
    render(
      <Harness
        initialState={makeState([
          list({ id: "daily", name: "Daily", kind: "daily" }),
        ])}
      />,
    );

    await user.click(screen.getByRole("button", { name: /add to daily/i }));
    await user.click(screen.getByRole("menuitem", { name: "Note" }));
    await user.type(screen.getByRole("textbox", { name: /note title/i }), "Keep");
    await user.keyboard("{Escape}");

    const dialog = screen.getByRole("dialog", { name: /unsaved note changes/i });
    expect(dialog).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: /^cancel$/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: /note title/i })).toHaveValue("Keep");

    await user.click(screen.getByRole("button", { name: /^cancel$/i }));
    const again = screen.getByRole("dialog", { name: /unsaved note changes/i });
    await user.click(within(again).getByRole("button", { name: /^save$/i }));
    expect(screen.getByRole("heading", { level: 2, name: "Keep" })).toBeInTheDocument();
  });
});

describe("NOTE-09 dirty list switch", () => {
  it("Save writes source list then switches", async () => {
    const user = userEvent.setup();
    render(
      <Harness
        initialState={makeState(
          [
            list({ id: "daily", name: "Daily", kind: "daily" }),
            list({ id: "rel", name: "Release", kind: "project" }),
          ],
          "daily",
        )}
      />,
    );

    await user.click(screen.getByRole("button", { name: /add to daily/i }));
    await user.click(screen.getByRole("menuitem", { name: "Note" }));
    await user.type(screen.getByRole("textbox", { name: /note title/i }), "FromDaily");
    await user.click(screen.getByRole("button", { name: /^release$/i }));

    const dialog = screen.getByRole("dialog", { name: /unsaved note changes/i });
    await user.click(within(dialog).getByRole("button", { name: /^save$/i }));

    expect(screen.getByRole("heading", { name: /release/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^daily$/i }));
    expect(screen.getByRole("button", { name: /fromdaily/i })).toBeInTheDocument();
  });
});

describe("NOTE-10 delete UI + undo", () => {
  it("Delete returns to list with undo and restores note", async () => {
    const user = userEvent.setup();
    const note: Note = {
      id: "n1",
      title: "Plan",
      bodyMarkdown: "Body",
      createdAt: "t",
      updatedAt: "t",
    };
    render(
      <Harness
        initialState={makeState([
          list({ id: "daily", name: "Daily", kind: "daily", notes: [note] }),
        ])}
      />,
    );

    await user.click(screen.getByRole("button", { name: /plan/i }));
    await user.click(screen.getByRole("button", { name: /^delete$/i }));

    expect(screen.queryByRole("button", { name: /plan/i })).not.toBeInTheDocument();
    expect(screen.getByText(/note deleted/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^undo$/i }));
    expect(screen.getByRole("button", { name: /plan/i })).toBeInTheDocument();
  });
});
