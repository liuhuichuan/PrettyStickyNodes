import type { PointerEvent as ReactPointerEvent } from "react";
import type { DockSide } from "../domain/dock";
import type { TodoList } from "../types/models";
import { beginUserWindowDrag } from "../lib/windowDragSession";
import { startWindowDrag } from "../lib/windowGeometry";

interface DockStripProps {
  side: DockSide;
  lists: TodoList[];
  activeListId: string;
  onSelect: (listId: string) => void;
}

export function DockStrip({
  side,
  lists,
  activeListId,
  onSelect,
}: DockStripProps) {
  const onDragPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("[data-dock-tab]")) {
      return;
    }
    beginUserWindowDrag();
    void startWindowDrag().catch((err: unknown) => {
      console.error("dock strip drag failed", err);
    });
  };

  return (
    <div
      className={`dock-strip dock-strip--${side}`}
      role="navigation"
      aria-label="Docked lists"
      onPointerDown={onDragPointerDown}
    >
      <div className="dock-strip__handle" aria-hidden="true" title="Drag to move" />
      <div className="dock-strip__tabs">
        {lists.map((list) => {
          const active = list.id === activeListId;
          return (
            <button
              key={list.id}
              type="button"
              data-dock-tab={list.id}
              className={`dock-strip__tab${active ? " is-active" : ""}`}
              title={list.name}
              aria-label={list.name}
              aria-current={active ? "true" : undefined}
              onPointerDown={(event) => {
                event.stopPropagation();
              }}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onSelect(list.id);
              }}
            >
              <span aria-hidden="true">{list.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
