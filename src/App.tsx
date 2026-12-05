import { listen } from "@tauri-apps/api/event";
import { useCallback, useEffect, useState } from "react";
import { StickyWindow } from "./components/StickyWindow";
import {
  completeTaskInActiveList,
  deleteTaskInActiveList,
  isUndoAvailable,
  restoreUndoneTask,
  type UndoEntry,
} from "./domain/complete";
import {
  archiveProjectList,
  createProjectList,
  deleteProjectList,
  renameProjectList,
  restoreArchivedList,
  restoreUndoneList,
} from "./domain/lists";
import {
  createLocalStorageDraftStore,
  resolveRecoveryDraft,
  type NoteRecoveryDraft,
} from "./domain/noteDraft";
import {
  deleteNoteInActiveList,
  restoreUndoneNote,
  upsertNoteInActiveList,
  type NoteDraft,
} from "./domain/notes";
import { dismissSortHint, reorderActiveListItems } from "./domain/reorder";
import { updateListScrollOffset } from "./domain/scroll";
import { appendTaskToActiveList, updateTaskTextInActiveList } from "./domain/tasks";
import { useAppState } from "./hooks/useAppState";
import { useEdgeDock } from "./hooks/useEdgeDock";
import "./App.css";

const draftStore = createLocalStorageDraftStore();

function App() {
  const { state, activeList, loading, error, persist } = useAppState();
  const { expandFromDock, morphing } = useEdgeDock(state, persist);
  const [undoByList, setUndoByList] = useState<Record<string, UndoEntry | undefined>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [creating, setCreating] = useState(false);
  const [renamingListId, setRenamingListId] = useState<string | null>(null);
  const [restoringListId, setRestoringListId] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [recoveryDraft, setRecoveryDraft] = useState<NoteRecoveryDraft | null>(null);

  const activeUndo =
    state && undoByList[state.activeListId] && isUndoAvailable(undoByList[state.activeListId], nowMs)
      ? undoByList[state.activeListId]
      : undefined;

  useEffect(() => {
    if (!state) return;
    const resolved = resolveRecoveryDraft(state, draftStore.load());
    if (!resolved.ok) {
      if (resolved.reason !== "missing") {
        draftStore.clear();
      }
      setRecoveryDraft(null);
      return;
    }
    setRecoveryDraft(resolved.draft);
  }, [state]);

  const onPersistDraft = useCallback((draft: NoteRecoveryDraft) => {
    draftStore.save(draft);
  }, []);

  const onClearDraft = useCallback(() => {
    draftStore.clear();
    setRecoveryDraft(null);
  }, []);

  useEffect(() => {
    if (!activeUndo) return;
    const remaining = Math.max(0, activeUndo.expiresAt - Date.now());
    const timer = window.setTimeout(() => setNowMs(Date.now()), remaining + 10);
    return () => window.clearTimeout(timer);
  }, [activeUndo]);

  useEffect(() => {
    // Skip in plain browser (Cursor Simple Browser / vite preview).
    if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) {
      return;
    }
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    void listen("open-archived-lists", () => {
      setCreating(false);
      setRenamingListId(null);
      setRestoringListId(null);
      setShowArchived(true);
    }).then((fn) => {
      if (cancelled) {
        fn();
        return;
      }
      unlisten = fn;
    });
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);

  const clearModes = () => {
    setCreating(false);
    setRenamingListId(null);
    setRestoringListId(null);
    setShowArchived(false);
  };

  const onSelectList = (listId: string) => {
    if (!state) return;
    clearModes();
    void persist({ ...state, activeListId: listId });
    setNowMs(Date.now());
  };

  const onStartCreate = () => {
    setRenamingListId(null);
    setRestoringListId(null);
    setShowArchived(false);
    setCreating(true);
  };

  const onCreateList = (name: string) => {
    if (!state) return;
    const result = createProjectList(state, name);
    if (!result.ok) return;
    clearModes();
    void persist(result.value.state);
  };

  const onStartRename = (listId: string) => {
    setCreating(false);
    setRestoringListId(null);
    setShowArchived(false);
    setRenamingListId(listId);
  };

  const onRenameList = (listId: string, name: string) => {
    if (!state) return;
    const result = renameProjectList(state, listId, name);
    if (!result.ok) return;
    clearModes();
    void persist(result.value.state);
  };

  const onArchiveList = (listId: string) => {
    if (!state) return;
    const result = archiveProjectList(state, listId);
    if (!result.ok) return;
    clearModes();
    void persist(result.value.state);
  };

  const onDeleteList = (listId: string) => {
    if (!state) return;
    const result = deleteProjectList(state, listId);
    if (!result.ok) return;
    clearModes();
    void persist(result.value.state);
    setUndoByList((prev) => ({ ...prev, [result.value.undo.listId]: result.value.undo }));
    setNowMs(Date.now());
  };

  const onRestoreList = (listId: string) => {
    if (!state) return;
    const result = restoreArchivedList(state, listId);
    if (!result.ok) {
      if (result.error.reason === "duplicate") {
        setCreating(false);
        setRenamingListId(null);
        setShowArchived(false);
        setRestoringListId(listId);
      }
      return;
    }
    clearModes();
    void persist(result.value.state);
  };

  const onConfirmRestore = (name: string) => {
    if (!state || !restoringListId) return;
    const result = restoreArchivedList(state, restoringListId, name);
    if (!result.ok) return;
    clearModes();
    void persist(result.value.state);
  };

  const onAddTask = (text: string) => {
    if (!state) return;
    const result = appendTaskToActiveList(state, text);
    if (!result.ok) return;
    void persist(result.value.state);
  };

  const onSaveNote = (draft: NoteDraft, noteId?: string) => {
    if (!state) return null;
    const result = upsertNoteInActiveList(state, draft, noteId);
    if (!result.ok) return null;
    void persist(result.value.state);
    return result.value.note;
  };

  const onDeleteNote = useCallback(
    (noteId: string) => {
      if (!state) return;
      const result = deleteNoteInActiveList(state, noteId);
      if (!result.ok) return;
      void persist(result.value.state);
      setUndoByList((prev) => ({ ...prev, [result.value.undo.listId]: result.value.undo }));
      setNowMs(Date.now());
    },
    [persist, state],
  );

  const onEditTask = (itemId: string, text: string) => {
    if (!state) return;
    const result = updateTaskTextInActiveList(state, itemId, text);
    if (!result.ok) return;
    void persist(result.value.state);
  };

  const onCompleteTask = useCallback(
    (itemId: string) => {
      if (!state) return;
      const result = completeTaskInActiveList(state, itemId);
      if (!result.ok) return;
      void persist(result.value.state);
      setUndoByList((prev) => ({ ...prev, [result.value.undo.listId]: result.value.undo }));
      setNowMs(Date.now());
    },
    [persist, state],
  );

  const onDeleteTask = useCallback(
    (itemId: string) => {
      if (!state) return;
      const result = deleteTaskInActiveList(state, itemId);
      if (!result.ok) return;
      void persist(result.value.state);
      setUndoByList((prev) => ({ ...prev, [result.value.undo.listId]: result.value.undo }));
      setNowMs(Date.now());
    },
    [persist, state],
  );

  const onScrollOffsetChange = useCallback(
    (offset: number) => {
      if (!state) return;
      const result = updateListScrollOffset(state, state.activeListId, offset);
      if (!result.ok) return;
      void persist(result.value.state);
    },
    [persist, state],
  );

  const onReorderTasks = useCallback(
    (fromIndex: number, toIndex: number) => {
      if (!state) return;
      const result = reorderActiveListItems(state, fromIndex, toIndex);
      if (!result.ok) return;
      void persist(result.value.state);
    },
    [persist, state],
  );

  const onDismissSortHint = useCallback(() => {
    if (!state) return;
    void persist(dismissSortHint(state));
  }, [persist, state]);

  const onUndo = () => {
    if (!state || !activeUndo) return;
    const result =
      activeUndo.kind === "list_delete"
        ? restoreUndoneList(state, activeUndo)
        : activeUndo.kind === "note_delete"
          ? restoreUndoneNote(state, activeUndo)
          : restoreUndoneTask(state, activeUndo);
    if (!result.ok) {
      setUndoByList((prev) => ({ ...prev, [activeUndo.listId]: undefined }));
      setNowMs(Date.now());
      return;
    }
    void persist(result.value.state);
    setUndoByList((prev) => ({ ...prev, [activeUndo.listId]: undefined }));
    setNowMs(Date.now());
  };

  if (loading) return <div className="app-status">Loading…</div>;
  if (error || !state || !activeList) return <div className="app-status">Failed to load note state.</div>;

  return (
    <StickyWindow
      state={state}
      activeList={activeList}
      creating={creating}
      renamingListId={renamingListId}
      restoringListId={restoringListId}
      showArchived={showArchived}
      morphing={morphing}
      onExpandFromDock={(listId) => {
        clearModes();
        void expandFromDock(listId);
        setNowMs(Date.now());
      }}
      onSelectList={onSelectList}
      onStartCreate={onStartCreate}
      onCancelMode={clearModes}
      onCreateList={onCreateList}
      onStartRename={onStartRename}
      onRenameList={onRenameList}
      onArchiveList={onArchiveList}
      onDeleteList={onDeleteList}
      onRestoreList={onRestoreList}
      onConfirmRestore={onConfirmRestore}
      onCloseArchived={() => setShowArchived(false)}
      onAddTask={onAddTask}
      onSaveNote={onSaveNote}
      onDeleteNote={onDeleteNote}
      onPersistDraft={onPersistDraft}
      onClearDraft={onClearDraft}
      recoveryDraft={recoveryDraft}
      onResumeDraft={() => setRecoveryDraft(null)}
      onDiscardDraft={onClearDraft}
      onEditTask={onEditTask}
      onCompleteTask={onCompleteTask}
      onDeleteTask={onDeleteTask}
      onScrollOffsetChange={onScrollOffsetChange}
      onReorderTasks={onReorderTasks}
      onDismissSortHint={onDismissSortHint}
      undoMessage={
        activeUndo
          ? activeUndo.kind === "list_delete"
            ? "List deleted"
            : activeUndo.kind === "note_delete"
              ? "Note deleted"
              : activeUndo.kind === "delete"
                ? "Task deleted"
                : "Task completed"
          : null
      }
      onUndo={onUndo}
    />
  );
}

export default App;
