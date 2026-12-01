import { getCurrentWindow } from "@tauri-apps/api/window";
import type { PointerEvent as ReactPointerEvent } from "react";
import { hideToTray } from "../lib/api";

interface TitleBarProps {
  title: string;
}

export function TitleBar({ title }: TitleBarProps) {
  const onDragPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0) {
      return;
    }
    // Always-on-top + transparent Windows webviews can ignore data-tauri-drag-region.
    void getCurrentWindow().startDragging();
  };

  return (
    <header className="title-bar" onPointerDown={onDragPointerDown}>
      <h1 className="title-bar__title">{title}</h1>
      <button
        type="button"
        className="title-bar__close"
        aria-label="Hide to tray"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          void hideToTray();
        }}
      >
        X
      </button>
    </header>
  );
}
