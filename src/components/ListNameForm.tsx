import { useEffect, useRef, useState } from "react";
import { MAX_LIST_NAME_LENGTH, validateListName } from "../domain/lists";
import type { TodoList } from "../types/models";

interface ListNameFormProps {
  lists: TodoList[];
  initialName?: string;
  excludeListId?: string;
  submitLabel: string;
  onSubmit: (name: string) => void;
  onCancel: () => void;
}

export function ListNameForm({
  lists,
  initialName = "",
  excludeListId,
  submitLabel,
  onSubmit,
  onCancel,
}: ListNameFormProps) {
  const [draft, setDraft] = useState(initialName);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const submit = () => {
    const result = validateListName(draft, lists, { excludeListId });
    if (!result.ok) {
      if (result.error.reason === "empty") {
        setError("Enter a list name.");
      } else if (result.error.reason === "too_long") {
        setError(`Keep names to ${MAX_LIST_NAME_LENGTH} characters or fewer.`);
      } else {
        setError("That name is already in use.");
      }
      return;
    }
    onSubmit(result.name);
  };

  return (
    <div className="list-name-form">
      <input
        ref={inputRef}
        className="list-name-form__input"
        type="text"
        aria-label="List name"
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
            onCancel();
          }
        }}
      />
      {error ? (
        <p className="list-name-form__error" role="alert">
          {error}
        </p>
      ) : (
        <p className="list-name-form__hint">Enter to save · Esc to cancel</p>
      )}
      <div className="list-name-form__actions">
        <button type="button" className="list-name-form__secondary" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="list-name-form__primary" onClick={submit}>
          {submitLabel}
        </button>
      </div>
    </div>
  );
}
