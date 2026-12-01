import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../App.css";
import type { AppState, Note, TodoList } from "../types/models";
import {
  NOTE_DRAFT_IDLE_MS,
  createMemoryDraftStore,
  resolveRecoveryDraft,
  toRecoveryDraft,
  type NoteRecoveryDraft,
} from "../domain/noteDraft";
import { stickyWindowProps } from "../test/stickyWindowProps";
import { StickyWindow } from "./StickyWindow";
import { NoteMarkdown } from "./NoteMarkdown";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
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

function makeState(notes: Note[] = []): AppState {
  return {
    schemaVersion: 3,
    window: { width: 520, height: 420 },
    firstRunSortHintDismissed: true,
    launchAtLogin: true,
    activeListId: "daily",
    lists: [list({ id: "daily", name: "Daily", kind: "daily", notes })],
  };
}

describe("NOTE-12 / NOTE-13 / NOTE-14 markdown UI", () => {
  it("renders safe markdown structures and local code scroll class", () => {
    render(
      <NoteMarkdown
        source={[
          "## Hello",
          "",
          "A **bold** [link](https://example.com) and [bad](javascript:alert(1))",
          "",
          "```",
          "long ".repeat(40),
          "```",
          "",
          "![diagram](https://example.com/a.png)",
          "",
          "<script>alert(1)</script>",
        ].join("\n")}
      />,
    );

    expect(screen.getByRole("heading", { level: 2, name: "Hello" })).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "link" });
    expect(link).toHaveAttribute("href", "https://example.com");
    expect(screen.queryByRole("link", { name: "bad" })).not.toBeInTheDocument();
    expect(screen.getByText("[diagram]")).toBeInTheDocument();
    expect(screen.getByText("<script>alert(1)</script>")).toBeInTheDocument();
    expect(document.querySelector(".note-md__code")).not.toBeNull();
  });
});

describe("NOTE-15 / NOTE-16 draft autosave and resume", () => {
  it("writes draft after idle and clears after discard", async () => {
    const store = createMemoryDraftStore();
    const onPersistDraft = vi.fn((draft: NoteRecoveryDraft) => {
      store.save(draft);
    });
    const onClearDraft = vi.fn(() => store.clear());
    const user = userEvent.setup();

    render(
      <StickyWindow
        {...stickyWindowProps(makeState(), {
          onPersistDraft,
          onClearDraft,
        })}
      />,
    );

    await user.click(screen.getByRole("button", { name: /add to daily/i }));
    await user.click(screen.getByRole("menuitem", { name: "Note" }));
    await user.type(screen.getByRole("textbox", { name: /note title/i }), "Temp");

    expect(store.load()).toBeNull();
    await vi.waitFor(
      () => {
        expect(onPersistDraft).toHaveBeenCalled();
        expect(store.load()?.title).toBe("Temp");
      },
      { timeout: NOTE_DRAFT_IDLE_MS + 1000 },
    );

    await user.click(screen.getByRole("button", { name: /^cancel$/i }));
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: /^discard$/i }),
    );
    expect(onClearDraft).toHaveBeenCalled();
    expect(store.load()).toBeNull();
  });

  it("offers Resume without overwriting saved note body", async () => {
    const user = userEvent.setup();
    const note: Note = {
      id: "n1",
      title: "Saved",
      bodyMarkdown: "official",
      createdAt: "t",
      updatedAt: "t",
    };
    const state = makeState([note]);
    const recovery = toRecoveryDraft(
      "daily",
      { title: "Saved", bodyMarkdown: "drafted" },
      "n1",
      "now",
    );
    const resolved = resolveRecoveryDraft(state, recovery);
    expect(resolved.ok).toBe(true);

    function ResumeHarness() {
      const [offer, setOffer] = useState<NoteRecoveryDraft | null>(
        resolved.ok ? resolved.draft : null,
      );

      return (
        <StickyWindow
          {...stickyWindowProps(state, {
            recoveryDraft: offer,
            onResumeDraft: () => setOffer(null),
            onDiscardDraft: () => setOffer(null),
          })}
        />
      );
    }

    render(<ResumeHarness />);

    expect(screen.getByText(/unsaved note draft found/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /saved/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^resume draft$/i }));

    expect(screen.getByRole("textbox", { name: /note body/i })).toHaveValue("drafted");
    expect(state.lists[0].notes[0].bodyMarkdown).toBe("official");
  });
});
