import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { COMPLETE_FEEDBACK_MS } from "../domain/complete";
import { noteSummary } from "../domain/notes";
import { resolveEditCommit } from "../domain/tasks";
import type { Note, TodoItem } from "../types/models";
import { ContextMenu } from "./ContextMenu";

interface TaskListProps {
  listId: string;
  items: TodoItem[];
  notes: Note[];
  scrollOffset: number;
  onEditTask: (itemId: string, text: string) => void;
  onCompleteTask: (itemId: string) => void;
  onDeleteTask: (itemId: string) => void;
  onScrollOffsetChange: (offset: number) => void;
  onReorderTasks: (fromIndex: number, toIndex: number) => void;
  onOpenNote?: (noteId: string) => void;
  focusNoteId?: string | null;
  onFocusNoteHandled?: () => void;
  onDragStateChange?: (dragging: boolean) => void;
}

type ContextMenuState = {
  itemId: string;
  x: number;
  y: number;
};

type DragState = {
  fromIndex: number;
  overIndex: number;
  pointerId: number;
};

export function TaskList({
  listId,
  items,
  notes,
  scrollOffset,
  onEditTask,
  onCompleteTask,
  onDeleteTask,
  onScrollOffsetChange,
  onReorderTasks,
  onOpenNote,
  focusNoteId = null,
  onFocusNoteHandled,
  onDragStateChange,
}: TaskListProps) {
  const sortedItems = [...items].sort((a, b) => a.order - b.order);
  const sortedNotes = [...notes].sort((a, b) =>
    a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0,
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendingCompleteId, setPendingCompleteId] = useState<string | null>(null);
  const [menu, setMenu] = useState<ContextMenuState | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const skipBlurCommit = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const scrollTimer = useRef<number | null>(null);
  const dragRef = useRef<DragState | null>(null);

  useEffect(() => {
    dragRef.current = drag;
    onDragStateChange?.(Boolean(drag));
  }, [drag, onDragStateChange]);

  useEffect(() => {
    return () => {
      onDragStateChange?.(false);
    };
  }, [onDragStateChange]);

  useEffect(() => {
    if (!focusNoteId) {
      return;
    }
    const node = listRef.current?.querySelector<HTMLElement>(
      `[data-note-id="${focusNoteId}"]`,
    );
    node?.focus();
    onFocusNoteHandled?.();
  }, [focusNoteId, onFocusNoteHandled, notes]);

  useEffect(() => {
    setDrag(null);
    const node = listRef.current;
    if (!node) {
      return;
    }
    node.scrollTop = scrollOffset;
  }, [listId]);

  useEffect(() => {
    return () => {
      if (scrollTimer.current !== null) {
        window.clearTimeout(scrollTimer.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!editingId) {
      return;
    }
    const node = inputRef.current;
    if (!node) {
      return;
    }
    node.focus();
    node.select();
  }, [editingId]);

  useEffect(() => {
    if (!pendingCompleteId) {
      return;
    }
    const timer = window.setTimeout(() => {
      onCompleteTask(pendingCompleteId);
      setPendingCompleteId(null);
    }, COMPLETE_FEEDBACK_MS);
    return () => window.clearTimeout(timer);
  }, [pendingCompleteId, onCompleteTask]);

  useEffect(() => {
    if (!menu) {
      return;
    }
    const close = () => setMenu(null);
    window.addEventListener("click", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [menu]);

  useEffect(() => {
    if (!drag) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setDrag(null);
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      const current = dragRef.current;
      if (!current || event.pointerId !== current.pointerId || !sectionRef.current) {
        return;
      }
      const overIndex = indexFromClientY(sectionRef.current, event.clientY, sortedItems.length);
      if (overIndex !== current.overIndex) {
        setDrag({ ...current, overIndex });
      }
    };

    const onPointerUp = (event: PointerEvent) => {
      const current = dragRef.current;
      if (!current || event.pointerId !== current.pointerId) {
        return;
      }
      const { fromIndex, overIndex } = current;
      setDrag(null);
      if (fromIndex !== overIndex) {
        onReorderTasks(fromIndex, overIndex);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, [drag, onReorderTasks, sortedItems.length]);

  const beginEdit = (item: TodoItem) => {
    if (pendingCompleteId || drag) {
      return;
    }
    skipBlurCommit.current = false;
    setMenu(null);
    setEditingId(item.id);
    setDraft(item.text);
    setError(null);
  };

  const cancelEdit = () => {
    skipBlurCommit.current = true;
    setEditingId(null);
    setDraft("");
    setError(null);
  };

  const commitEdit = (itemId: string, raw: string) => {
    const commit = resolveEditCommit(raw);
    if (commit.action === "revert") {
      cancelEdit();
      return;
    }
    if (commit.action === "reject_too_long") {
      setError(`Keep tasks to ${commit.max} characters or fewer.`);
      skipBlurCommit.current = false;
      return;
    }

    const original = items.find((item) => item.id === itemId);
    if (!original || original.text !== commit.text) {
      onEditTask(itemId, commit.text);
    }
    skipBlurCommit.current = true;
    setEditingId(null);
    setDraft("");
    setError(null);
  };

  const requestComplete = (item: TodoItem) => {
    if (editingId || pendingCompleteId || drag) {
      return;
    }
    setMenu(null);
    setPendingCompleteId(item.id);
  };

  const requestDelete = (itemId: string) => {
    if (pendingCompleteId || drag) {
      return;
    }
    if (editingId === itemId) {
      cancelEdit();
    }
    setMenu(null);
    onDeleteTask(itemId);
  };

  const startDrag = (index: number, event: ReactPointerEvent<HTMLButtonElement>) => {
    if (editingId || pendingCompleteId) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    setMenu(null);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // ignore
    }
    setDrag({ fromIndex: index, overIndex: index, pointerId: event.pointerId });
  };

  return (
    <div
      ref={listRef}
      className="task-list"
      onScroll={(event) => {
        const next = event.currentTarget.scrollTop;
        if (scrollTimer.current !== null) {
          window.clearTimeout(scrollTimer.current);
        }
        scrollTimer.current = window.setTimeout(() => {
          onScrollOffsetChange(next);
        }, 150);
      }}
    >
      {sortedItems.length > 0 ? (
        <section ref={sectionRef} className="task-list__section" aria-label="Tasks">
          {sortedItems.map((item, index) => {
            const editing = editingId === item.id;
            const completing = pendingCompleteId === item.id;
            const dragging = drag?.fromIndex === index;
            const showInsertBefore = Boolean(drag) && drag!.overIndex === index && drag!.fromIndex !== drag!.overIndex;
            return (
              <div key={item.id} className="task-row-wrap">
                {showInsertBefore ? <div className="task-insert-line" aria-hidden="true" /> : null}
                <article
                  className={`task-row${editing ? " is-editing" : ""}${completing ? " is-completing" : ""}${dragging ? " is-dragging" : ""}`}
                  tabIndex={editing || drag ? -1 : 0}
                  aria-label={`Task ${item.text}`}
                  onMouseDown={(event) => {
                    if (event.button === 2 && editingId === item.id) {
                      skipBlurCommit.current = true;
                    }
                  }}
                  onContextMenu={(event) => {
                    if (completing || drag) return;
                    event.preventDefault();
                    setMenu({ itemId: item.id, x: event.clientX, y: event.clientY });
                  }}
                  onKeyDown={(event) => {
                    if (editing || completing || drag) return;
                    if (event.key === "Delete") {
                      event.preventDefault();
                      requestDelete(item.id);
                    }
                  }}
                >
                  <button
                    type="button"
                    className={`task-row__check${completing ? " is-checked" : ""}`}
                    role="checkbox"
                    aria-checked={completing || item.completed}
                    aria-label={`Mark ${item.text} complete`}
                    disabled={Boolean(editing || pendingCompleteId || drag)}
                    onClick={() => requestComplete(item)}
                  >
                    {completing ? "✓" : ""}
                  </button>
                  {editing ? (
                    <div className="task-row__editor">
                      <input
                        ref={inputRef}
                        className="task-row__input"
                        type="text"
                        role="textbox"
                        aria-label="Edit task"
                        aria-invalid={error ? true : undefined}
                        value={draft}
                        onChange={(event) => {
                          setDraft(event.target.value);
                          if (error) setError(null);
                        }}
                        onKeyDown={(event) => {
                          if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                          if (event.key === "Enter") {
                            event.preventDefault();
                            commitEdit(item.id, draft);
                          } else if (event.key === "Escape") {
                            event.preventDefault();
                            cancelEdit();
                          }
                        }}
                        onBlur={() => {
                          if (skipBlurCommit.current) {
                            skipBlurCommit.current = false;
                            return;
                          }
                          commitEdit(item.id, draft);
                        }}
                      />
                      {error ? <p className="task-row__error" role="alert">{error}</p> : null}
                    </div>
                  ) : (
                    <p className={`task-row__text${completing ? " is-complete" : ""}`} onDoubleClick={() => beginEdit(item)}>{item.text}</p>
                  )}
                  <button
                    type="button"
                    className="task-row__handle"
                    aria-label={`Reorder ${item.text}`}
                    disabled={Boolean(editing || pendingCompleteId)}
                    onPointerDown={(event) => startDrag(index, event)}
                  >
                    ⋮⋮
                  </button>
                </article>
              </div>
            );
          })}
        </section>
      ) : null}

      {menu ? (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          label="Task actions"
          onClick={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            role="menuitem"
            className="task-menu__item"
            onClick={() => requestDelete(menu.itemId)}
          >
            Delete
          </button>
        </ContextMenu>
      ) : null}

      {sortedNotes.length > 0 ? (
        <section className="task-list__section" aria-label="Notes">
          <h2 className="task-list__heading">Notes</h2>
          {sortedNotes.map((note) => {
            const summary = noteSummary(note);
            return (
              <article
                key={note.id}
                className="note-row"
                role="button"
                tabIndex={0}
                data-note-id={note.id}
                aria-label={summary.title}
                onClick={() => onOpenNote?.(note.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onOpenNote?.(note.id);
                  }
                }}
              >
                <h3>{summary.title}</h3>
                <p>{summary.body}</p>
              </article>
            );
          })}
        </section>
      ) : null}

      {sortedItems.length === 0 && sortedNotes.length === 0 ? (
        <p className="task-list__empty">No tasks yet. Add one below.</p>
      ) : null}
    </div>
  );
}

function indexFromClientY(section: HTMLElement, clientY: number, count: number): number {
  const rows = [...section.querySelectorAll<HTMLElement>(".task-row")];
  for (let index = 0; index < rows.length; index += 1) {
    const rect = rows[index].getBoundingClientRect();
    if (clientY < rect.top + rect.height / 2) {
      return index;
    }
  }
  return Math.max(0, count - 1);
}

