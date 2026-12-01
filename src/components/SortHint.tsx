interface SortHintProps {
  onDismiss: () => void;
}

export function SortHint({ onDismiss }: SortHintProps) {
  return (
    <div className="sort-hint" role="status">
      <span>Drag tasks to reorder</span>
      <button type="button" className="sort-hint__button" onClick={onDismiss}>
        Got it
      </button>
    </div>
  );
}
