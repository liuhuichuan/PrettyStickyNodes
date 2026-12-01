import type { TodoList } from "../types/models";

interface ArchivedListsPanelProps {
  lists: TodoList[];
  onRestore: (listId: string) => void;
  onClose: () => void;
}

export function ArchivedListsPanel({ lists, onRestore, onClose }: ArchivedListsPanelProps) {
  const archived = lists.filter((list) => list.archived);

  return (
    <div className="archived-panel" role="region" aria-label="Archived lists">
      <div className="archived-panel__header">
        <h2>Archived lists</h2>
        <button type="button" className="archived-panel__close" onClick={onClose}>
          Close
        </button>
      </div>
      {archived.length === 0 ? (
        <p className="archived-panel__empty">No archived lists.</p>
      ) : (
        <ul className="archived-panel__list">
          {archived.map((list) => (
            <li key={list.id} className="archived-panel__item">
              <span title={list.name}>{list.name}</span>
              <button type="button" onClick={() => onRestore(list.id)}>
                Restore
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
