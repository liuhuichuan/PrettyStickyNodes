import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { activeLists } from "../domain/lists";
import { isWindowDocked } from "../domain/dock";
import type { AppState, Note, TodoList } from "../types/models";
import {
  NOTE_DRAFT_IDLE_MS,
  toRecoveryDraft,
  type NoteRecoveryDraft,
} from "../domain/noteDraft";
import {
  isNoteDraftDirty,
  validateNoteDraft,
  type NoteDraft,
} from "../domain/notes";
import { AddEntry } from "./AddEntry";
import { ArchivedListsPanel } from "./ArchivedListsPanel";
import { DockStrip } from "./DockStrip";
import { ListNameForm } from "./ListNameForm";
import { NoteMarkdown } from "./NoteMarkdown";
import { SideTabs } from "./SideTabs";
import { SortHint } from "./SortHint";
import { TaskList } from "./TaskList";
import { TitleBar } from "./TitleBar";
import { UndoBar } from "./UndoBar";

interface StickyWindowProps {
  state: AppState;
  activeList: TodoList;
  creating: boolean;
  renamingListId: string | null;
  restoringListId: string | null;
  showArchived: boolean;
  /** True while the OS window is resizing between strip and full note. */
  morphing?: boolean;
  onExpandFromDock?: (listId: string) => void;
  onSelectList: (listId: string) => void;
  onStartCreate: () => void;
  onCancelMode: () => void;
  onCreateList: (name: string) => void;
  onStartRename: (listId: string) => void;
  onRenameList: (listId: string, name: string) => void;
  onArchiveList: (listId: string) => void;
  onDeleteList: (listId: string) => void;
  onRestoreList: (listId: string) => void;
  onConfirmRestore: (name: string) => void;
  onCloseArchived: () => void;
  onAddTask: (text: string) => void;
  onSaveNote: (draft: NoteDraft, noteId?: string) => Note | null;
  onDeleteNote: (noteId: string) => void;
  onPersistDraft?: (draft: NoteRecoveryDraft) => void;
  onClearDraft?: () => void;
  recoveryDraft?: NoteRecoveryDraft | null;
  onResumeDraft?: () => void;
  onDiscardDraft?: () => void;
  onEditTask: (itemId: string, text: string) => void;
  onCompleteTask: (itemId: string) => void;
  onDeleteTask: (itemId: string) => void;
  onScrollOffsetChange: (offset: number) => void;
  onReorderTasks: (fromIndex: number, toIndex: number) => void;
  onDismissSortHint: () => void;
  undoMessage: string | null;
  onUndo: () => void;
}

type NoteView =
  | { mode: "list" }
  | { mode: "read"; noteId: string }
  | { mode: "edit"; noteId?: string; draft: NoteDraft; baseline: NoteDraft }
  | { mode: "preview"; noteId?: string; draft: NoteDraft; baseline: NoteDraft };

type PendingNav =
  | { kind: "leave" }
  | { kind: "switch_list"; listId: string };

function noteById(list: TodoList, id: string): Note | null {
  return list.notes.find((n) => n.id === id) ?? null;
}

function emptyDraft(): NoteDraft {
  return { title: "", bodyMarkdown: "" };
}

export function StickyWindow({
  state,
  activeList,
  creating,
  renamingListId,
  restoringListId,
  showArchived,
  morphing = false,
  onExpandFromDock,
  onSelectList,
  onStartCreate,
  onCancelMode,
  onCreateList,
  onStartRename,
  onRenameList,
  onArchiveList,
  onDeleteList,
  onRestoreList,
  onConfirmRestore,
  onCloseArchived,
  onAddTask,
  onSaveNote,
  onDeleteNote,
  onPersistDraft,
  onClearDraft,
  recoveryDraft = null,
  onResumeDraft,
  onDiscardDraft,
  onEditTask,
  onCompleteTask,
  onDeleteTask,
  onScrollOffsetChange,
  onReorderTasks,
  onDismissSortHint,
  undoMessage,
  onUndo,
}: StickyWindowProps) {
  const [dragging, setDragging] = useState(false);
  const [noteView, setNoteView] = useState<NoteView>({ mode: "list" });
  const [noteError, setNoteError] = useState<string | null>(null);
  const [pendingNav, setPendingNav] = useState<PendingNav | null>(null);
  const [focusNoteId, setFocusNoteId] = useState<string | null>(null);
  const backButtonRef = useRef<HTMLButtonElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);

  const renamingList = renamingListId
    ? state.lists.find((list) => list.id === renamingListId) ?? null
    : null;
  const restoringList = restoringListId
    ? state.lists.find((list) => list.id === restoringListId) ?? null
    : null;

  const currentNote = useMemo(() => {
    if (noteView.mode !== "read") {
      return null;
    }
    return noteById(activeList, noteView.noteId);
  }, [activeList, noteView]);

  const title = showArchived
    ? "Archived lists"
    : creating
      ? "New list"
      : restoringList
        ? `Restore ${restoringList.name}`
        : renamingList
          ? `Rename ${renamingList.name}`
          : noteView.mode === "edit" || noteView.mode === "preview"
            ? "Edit note"
            : activeList.kind === "daily"
              ? "Today’s focus"
              : activeList.name || "New list";

  const inFormMode =
    creating ||
    Boolean(renamingList) ||
    Boolean(restoringList) ||
    showArchived ||
    noteView.mode !== "list";
  const showSortHint =
    !inFormMode &&
    !state.firstRunSortHintDismissed &&
    activeList.items.length > 1;

  const editorOpen = noteView.mode === "edit" || noteView.mode === "preview";
  const dirty =
    editorOpen && isNoteDraftDirty(noteView.baseline, noteView.draft);

  useEffect(() => {
    if (!editorOpen || !dirty || !onPersistDraft) {
      return;
    }
    const timer = window.setTimeout(() => {
      if (noteView.mode !== "edit" && noteView.mode !== "preview") {
        return;
      }
      onPersistDraft(
        toRecoveryDraft(activeList.id, noteView.draft, noteView.noteId),
      );
    }, NOTE_DRAFT_IDLE_MS);
    return () => window.clearTimeout(timer);
  }, [activeList.id, dirty, editorOpen, noteView, onPersistDraft]);

  useEffect(() => {
    if (noteView.mode === "read") {
      backButtonRef.current?.focus();
      return;
    }
    if (noteView.mode === "edit") {
      titleInputRef.current?.focus();
    }
  }, [noteView.mode]);

  const leaveEditorClean = (view: NoteView & { mode: "edit" | "preview" }) => {
    setNoteError(null);
    setPendingNav(null);
    onClearDraft?.();
    if (view.noteId) {
      setNoteView({ mode: "read", noteId: view.noteId });
    } else {
      setNoteView({ mode: "list" });
      setFocusNoteId(null);
    }
  };

  const resumeRecoveryDraft = () => {
    if (!recoveryDraft) return;
    const draft = {
      title: recoveryDraft.title,
      bodyMarkdown: recoveryDraft.bodyMarkdown,
    };
    setNoteError(null);
    setPendingNav(null);
    setNoteView({
      mode: "edit",
      noteId: recoveryDraft.noteId,
      draft,
      baseline: draft,
    });
    onResumeDraft?.();
  };

  const openNewNote = () => {
    const draft = emptyDraft();
    setNoteError(null);
    setPendingNav(null);
    setNoteView({ mode: "edit", draft, baseline: draft });
  };

  const openReadNote = (noteId: string) => {
    setNoteError(null);
    setPendingNav(null);
    setFocusNoteId(null);
    setNoteView({ mode: "read", noteId });
  };

  const backToListFromNote = (noteId?: string) => {
    setNoteError(null);
    setPendingNav(null);
    setNoteView({ mode: "list" });
    if (noteId) {
      setFocusNoteId(noteId);
    }
  };

  const requestLeaveEditor = () => {
    if (!editorOpen) return;
    if (!dirty) {
      leaveEditorClean(noteView);
      return;
    }
    setPendingNav({ kind: "leave" });
  };

  const saveNoteDraft = (
    draft: NoteDraft,
    noteId?: string,
  ): Note | null => {
    const validated = validateNoteDraft(draft);
    if (!validated.ok) {
      if (validated.error.reason === "empty") {
        setNoteError("Add a title or some text");
      } else if (validated.error.reason === "title_too_long") {
        setNoteError(`Title must be ${validated.error.max} characters or fewer`);
      } else {
        setNoteError(`Body must be ${validated.error.max} characters or fewer`);
      }
      return null;
    }

    const saved = onSaveNote(validated.value, noteId);
    if (!saved) {
      setNoteError("Could not save note");
      return null;
    }

    setNoteError(null);
    setPendingNav(null);
    onClearDraft?.();
    setNoteView({ mode: "read", noteId: saved.id });
    return saved;
  };

  const resolvePending = (choice: "save" | "discard" | "cancel") => {
    if (!pendingNav || !editorOpen) {
      setPendingNav(null);
      return;
    }

    if (choice === "cancel") {
      setPendingNav(null);
      return;
    }

    if (choice === "discard") {
      const nav = pendingNav;
      leaveEditorClean(noteView);
      if (nav.kind === "switch_list") {
        onSelectList(nav.listId);
      }
      return;
    }

    const saved = saveNoteDraft(noteView.draft, noteView.noteId);
    if (!saved) {
      return;
    }
    if (pendingNav.kind === "switch_list") {
      setNoteView({ mode: "list" });
      onSelectList(pendingNav.listId);
    }
  };

  const handleSelectList = (listId: string) => {
    if (listId === state.activeListId && noteView.mode === "list") {
      onSelectList(listId);
      return;
    }
    if (!editorOpen) {
      setNoteView({ mode: "list" });
      onSelectList(listId);
      return;
    }
    if (!dirty) {
      leaveEditorClean(noteView);
      onSelectList(listId);
      return;
    }
    setPendingNav({ kind: "switch_list", listId });
  };

  const onEditorKeyDown = (
    event: ReactKeyboardEvent<HTMLTextAreaElement | HTMLInputElement>,
  ) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      requestLeaveEditor();
      return;
    }
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      if (editorOpen) {
        saveNoteDraft(noteView.draft, noteView.noteId);
      }
    }
  };

  if (morphing) {
    return (
      <div className="dock-morph" aria-busy="true" aria-label="Resizing note">
        <div className="dock-morph__bar" />
        <div className="dock-morph__body" />
      </div>
    );
  }

  if (isWindowDocked(state.window)) {
    return (
      <DockStrip
        side={state.window.dockSide}
        lists={activeLists(state.lists)}
        activeListId={state.activeListId}
        onSelect={(listId) => {
          if (onExpandFromDock) {
            onExpandFromDock(listId);
            return;
          }
          onSelectList(listId);
        }}
      />
    );
  }

  return (
    <div className="sticky-shell sticky-shell--reveal">
      <div className="sticky-panel">
        <TitleBar title={title} />
        <div className="sticky-body">
          {showArchived ? (
            <ArchivedListsPanel
              lists={state.lists}
              onRestore={onRestoreList}
              onDelete={onDeleteList}
              onClose={onCloseArchived}
            />
          ) : creating ? (
            <ListNameForm
              lists={state.lists}
              submitLabel="Create"
              onSubmit={onCreateList}
              onCancel={onCancelMode}
            />
          ) : restoringList ? (
            <ListNameForm
              lists={state.lists}
              initialName={restoringList.name}
              excludeListId={restoringList.id}
              submitLabel="Restore"
              onSubmit={onConfirmRestore}
              onCancel={onCancelMode}
            />
          ) : renamingList ? (
            <ListNameForm
              lists={state.lists}
              initialName={renamingList.name}
              excludeListId={renamingList.id}
              submitLabel="Rename"
              onSubmit={(name) => onRenameList(renamingList.id, name)}
              onCancel={onCancelMode}
            />
          ) : noteView.mode === "read" ? (
            <div className="note-reader">
              <div className="note-reader__actions">
                <button
                  ref={backButtonRef}
                  type="button"
                  onClick={() =>
                    backToListFromNote(
                      noteView.mode === "read" ? noteView.noteId : undefined,
                    )
                  }
                >
                  Back to list
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const note = currentNote;
                    if (!note) return;
                    const draft = {
                      title: note.title,
                      bodyMarkdown: note.bodyMarkdown,
                    };
                    setNoteError(null);
                    setPendingNav(null);
                    setNoteView({
                      mode: "edit",
                      noteId: note.id,
                      draft,
                      baseline: draft,
                    });
                  }}
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!currentNote) return;
                    const id = currentNote.id;
                    onDeleteNote(id);
                    backToListFromNote();
                  }}
                >
                  Delete
                </button>
              </div>
              {currentNote ? (
                <>
                  <h2>{currentNote.title || "Untitled note"}</h2>
                  <div className="note-reader__body">
                    <NoteMarkdown source={currentNote.bodyMarkdown} />
                  </div>
                </>
              ) : (
                <p className="task-list__empty">Note not found.</p>
              )}
            </div>
          ) : editorOpen ? (
            <div className="note-editor">
              <input
                ref={titleInputRef}
                className="note-editor__title"
                aria-label="Note title"
                placeholder="Note title"
                value={noteView.draft.title}
                onChange={(event) => {
                  setNoteError(null);
                  setNoteView({
                    ...noteView,
                    draft: { ...noteView.draft, title: event.target.value },
                  });
                }}
                onKeyDown={onEditorKeyDown}
              />
              {noteView.mode === "preview" ? (
                <div className="note-editor__preview">
                  <h3>{noteView.draft.title || "Untitled note"}</h3>
                  <NoteMarkdown source={noteView.draft.bodyMarkdown} />
                </div>
              ) : (
                <textarea
                  className="note-editor__body"
                  aria-label="Note body"
                  placeholder="Write markdown..."
                  value={noteView.draft.bodyMarkdown}
                  onChange={(event) => {
                    setNoteError(null);
                    setNoteView({
                      ...noteView,
                      draft: {
                        ...noteView.draft,
                        bodyMarkdown: event.target.value,
                      },
                    });
                  }}
                  onKeyDown={onEditorKeyDown}
                />
              )}
              {noteError ? (
                <p className="note-editor__error" role="alert">
                  {noteError}
                </p>
              ) : null}
              <div className="note-editor__actions">
                <button
                  type="button"
                  onClick={() => {
                    setNoteError(null);
                    setNoteView(
                      noteView.mode === "preview"
                        ? { ...noteView, mode: "edit" }
                        : { ...noteView, mode: "preview" },
                    );
                  }}
                >
                  {noteView.mode === "preview" ? "Back to edit" : "Preview"}
                </button>
                <button
                  type="button"
                  onClick={() => saveNoteDraft(noteView.draft, noteView.noteId)}
                >
                  Save
                </button>
                <button type="button" onClick={requestLeaveEditor}>
                  Cancel
                </button>
              </div>
              {pendingNav ? (
                <div
                  className="note-dirty"
                  role="dialog"
                  aria-label="Unsaved note changes"
                >
                  <p className="note-dirty__copy">Save changes to this note?</p>
                  <div className="note-dirty__actions">
                    <button type="button" onClick={() => resolvePending("save")}>
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => resolvePending("discard")}
                    >
                      Discard
                    </button>
                    <button
                      type="button"
                      onClick={() => resolvePending("cancel")}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <>
              {showSortHint ? <SortHint onDismiss={onDismissSortHint} /> : null}
              {recoveryDraft ? (
                <div className="note-resume" role="status">
                  <p className="note-resume__copy">Unsaved note draft found.</p>
                  <div className="note-resume__actions">
                    <button type="button" onClick={resumeRecoveryDraft}>
                      Resume draft
                    </button>
                    <button type="button" onClick={() => onDiscardDraft?.()}>
                      Discard
                    </button>
                  </div>
                </div>
              ) : null}
              <TaskList
                listId={activeList.id}
                items={activeList.items}
                notes={activeList.notes}
                scrollOffset={activeList.scrollOffset}
                onEditTask={onEditTask}
                onCompleteTask={onCompleteTask}
                onDeleteTask={onDeleteTask}
                onScrollOffsetChange={onScrollOffsetChange}
                onReorderTasks={onReorderTasks}
                onDragStateChange={setDragging}
                onOpenNote={openReadNote}
                focusNoteId={focusNoteId}
                onFocusNoteHandled={() => setFocusNoteId(null)}
              />
              {undoMessage ? (
                <UndoBar message={undoMessage} onUndo={onUndo} />
              ) : null}
              <AddEntry
                listName={activeList.kind === "daily" ? "Daily" : activeList.name}
                onAddTask={onAddTask}
                onAddNote={openNewNote}
              />
            </>
          )}
        </div>
      </div>
      <SideTabs
        lists={state.lists}
        activeListId={state.activeListId}
        creating={inFormMode}
        interactionLocked={dragging}
        onSelect={handleSelectList}
        onStartCreate={onStartCreate}
        onRename={onStartRename}
        onArchive={onArchiveList}
        onDelete={onDeleteList}
        onRestore={onRestoreList}
      />
    </div>
  );
}
