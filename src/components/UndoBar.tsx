interface UndoBarProps {
  message: string;
  onUndo: () => void;
}

export function UndoBar({ message, onUndo }: UndoBarProps) {
  return (
    <div className="undo-bar" role="status">
      <span>{message}</span>
      <button type="button" className="undo-bar__button" onClick={onUndo}>
        Undo
      </button>
    </div>
  );
}
