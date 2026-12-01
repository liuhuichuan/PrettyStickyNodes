import { useEffect, useState } from "react";
import { archivedLists, pickVisibleTabs } from "../domain/lists";
import type { TodoList } from "../types/models";
import { ContextMenu } from "./ContextMenu";

interface SideTabsProps {
  lists: TodoList[];
  activeListId: string;
  creating: boolean;
  interactionLocked?: boolean;
  onSelect: (listId: string) => void;
  onStartCreate: () => void;
  onRename: (listId: string) => void;
  onArchive: (listId: string) => void;
  onDelete: (listId: string) => void;
  onRestore: (listId: string) => void;
}

type MenuState =
  | { kind: "tab"; listId: string; x: number; y: number }
  | { kind: "more"; x: number; y: number }
  | null;

export function SideTabs({
  lists,
  activeListId,
  creating,
  interactionLocked = false,
  onSelect,
  onStartCreate,
  onRename,
  onArchive,
  onDelete,
  onRestore,
}: SideTabsProps) {
  const visible = pickVisibleTabs(lists, activeListId, 3);
  const hiddenActive = lists.filter(
    (list) => !list.archived && !visible.some((entry) => entry.id === list.id),
  );
  const archived = archivedLists(lists);
  const showMore = hiddenActive.length > 0 || archived.length > 0;
  const [menu, setMenu] = useState<MenuState>(null);

  useEffect(() => {
    if (!menu) {
      return;
    }
    const close = () => setMenu(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [menu]);

  return (
    <aside className="side-tabs" aria-label="Lists">
      {visible.map((list) => {
        const active = list.id === activeListId && !creating;
        return (
          <button
            key={list.id}
            type="button"
            className={`side-tabs__tab${active ? " is-active" : ""}`}
            title={list.name}
            disabled={interactionLocked}
            onClick={() => {
              if (interactionLocked) return;
              onSelect(list.id);
            }}
            onContextMenu={(event) => {
              if (list.kind === "daily" || interactionLocked) {
                return;
              }
              event.preventDefault();
              setMenu({ kind: "tab", listId: list.id, x: event.clientX, y: event.clientY });
            }}
          >
            <span>{list.name}</span>
          </button>
        );
      })}

      {showMore ? (
        <button
          type="button"
          className="side-tabs__tab side-tabs__more"
          aria-haspopup="menu"
          onClick={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            setMenu({ kind: "more", x: rect.left, y: rect.bottom + 4 });
          }}
        >
          More lists…
        </button>
      ) : null}

      <button
        type="button"
        className="side-tabs__new"
        disabled={creating}
        onClick={() => {
          if (creating) return;
          onStartCreate();
        }}
      >
        + New list
      </button>

      {menu?.kind === "tab" ? (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          label="List actions"
          onClick={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            role="menuitem"
            className="task-menu__item"
            onClick={() => {
              const listId = menu.listId;
              setMenu(null);
              onRename(listId);
            }}
          >
            Rename
          </button>
          <button
            type="button"
            role="menuitem"
            className="task-menu__item"
            onClick={() => {
              const listId = menu.listId;
              setMenu(null);
              onArchive(listId);
            }}
          >
            Archive
          </button>
          <button
            type="button"
            role="menuitem"
            className="task-menu__item"
            onClick={() => {
              const listId = menu.listId;
              setMenu(null);
              onDelete(listId);
            }}
          >
            Delete
          </button>
        </ContextMenu>
      ) : null}

      {menu?.kind === "more" ? (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          className="task-menu task-menu--lists"
          label="More lists"
          onClick={(event) => event.stopPropagation()}
        >
          {hiddenActive.length > 0 ? (
            <>
              <p className="task-menu__label">Lists</p>
              {hiddenActive.map((list) => (
                <button
                  key={list.id}
                  type="button"
                  role="menuitem"
                  className="task-menu__item"
                  onClick={() => {
                    setMenu(null);
                    onSelect(list.id);
                  }}
                >
                  {list.name}
                </button>
              ))}
            </>
          ) : null}
          {archived.length > 0 ? (
            <>
              <p className="task-menu__label">Archived</p>
              {archived.map((list) => (
                <button
                  key={list.id}
                  type="button"
                  role="menuitem"
                  className="task-menu__item"
                  onClick={() => {
                    setMenu(null);
                    onRestore(list.id);
                  }}
                >
                  Restore {list.name}
                </button>
              ))}
            </>
          ) : null}
        </ContextMenu>
      ) : null}
    </aside>
  );
}
