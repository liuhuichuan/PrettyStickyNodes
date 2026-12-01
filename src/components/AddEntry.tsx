import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  MAX_TASK_TEXT_LENGTH,
  countUnicodeCodePoints,
  normalizeTaskText,
  validateTaskText,
} from "../domain/tasks";

type AddKind = "task" | "note";

interface AddEntryProps {
  listName: string;
  onAddTask: (text: string) => void;
  onAddNote: () => void;
}

interface MenuAnchor {
  left: number;
  width: number;
  bottom: number;
}

export function AddEntry({ listName, onAddTask, onAddNote }: AddEntryProps) {
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<MenuAnchor | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (composing) {
      inputRef.current?.focus();
    }
  }, [composing]);

  useLayoutEffect(() => {
    if (!pickerOpen || !buttonRef.current) {
      setMenuAnchor(null);
      return;
    }

    const updateAnchor = () => {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) {
        return;
      }
      setMenuAnchor({
        left: rect.left,
        width: rect.width,
        bottom: window.innerHeight - rect.top + 6,
      });
    };

    updateAnchor();
    window.addEventListener("resize", updateAnchor);
    return () => window.removeEventListener("resize", updateAnchor);
  }, [pickerOpen]);

  useEffect(() => {
    if (!pickerOpen) {
      return;
    }

    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setPickerOpen(false);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPickerOpen(false);
      }
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [pickerOpen]);

  const openComposer = () => {
    setDraft("");
    setError(null);
    setComposing(true);
  };

  const closeComposer = () => {
    setDraft("");
    setError(null);
    setComposing(false);
  };

  const chooseKind = (kind: AddKind) => {
    setPickerOpen(false);
    if (kind === "task") {
      openComposer();
    } else {
      onAddNote();
    }
  };

  const submit = () => {
    const result = validateTaskText(draft);
    if (!result.ok) {
      if (result.error.reason === "empty") {
        closeComposer();
        return;
      }
      if (result.error.reason === "too_long") {
        setError(`Keep tasks to ${MAX_TASK_TEXT_LENGTH} characters or fewer.`);
        return;
      }
      return;
    }

    onAddTask(result.text);
    closeComposer();
  };

  if (!composing) {
    return (
      <div className="add-entry">
        <button
          ref={buttonRef}
          type="button"
          className="add-entry__button"
          aria-haspopup="menu"
          aria-expanded={pickerOpen}
          onClick={() => setPickerOpen((v) => !v)}
        >
          + Add to {listName}
        </button>
        {pickerOpen && menuAnchor
          ? createPortal(
              <div
                ref={menuRef}
                className="task-menu add-entry__menu"
                role="menu"
                style={{
                  left: menuAnchor.left,
                  width: menuAnchor.width,
                  bottom: menuAnchor.bottom,
                  top: "auto",
                }}
              >
                <button
                  type="button"
                  className="task-menu__item"
                  role="menuitem"
                  onClick={() => chooseKind("task")}
                >
                  Task
                </button>
                <button
                  type="button"
                  className="task-menu__item"
                  role="menuitem"
                  onClick={() => chooseKind("note")}
                >
                  Note
                </button>
              </div>,
              document.body,
            )
          : null}
      </div>
    );
  }

  return (
    <div className="add-entry add-entry--composing">
      <input
        ref={inputRef}
        className="add-entry__input"
        type="text"
        role="textbox"
        aria-label="New task"
        aria-invalid={error ? true : undefined}
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          if (error) {
            setError(null);
          }
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || event.keyCode === 229) {
            return;
          }
          if (event.key === "Enter") {
            event.preventDefault();
            submit();
          } else if (event.key === "Escape") {
            event.preventDefault();
            closeComposer();
          }
        }}
      />
      {error ? (
        <p className="add-entry__error" role="alert">
          {error}
        </p>
      ) : (
        <p className="add-entry__hint">
          Enter to add · Esc to cancel
          {countUnicodeCodePoints(normalizeTaskText(draft)) > MAX_TASK_TEXT_LENGTH - 20
            ? ` · ${countUnicodeCodePoints(draft)}/${MAX_TASK_TEXT_LENGTH}`
            : ""}
        </p>
      )}
    </div>
  );
}
