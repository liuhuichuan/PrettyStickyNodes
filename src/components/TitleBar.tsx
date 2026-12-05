import type { PointerEvent as ReactPointerEvent } from "react";
import { hideToTray } from "../lib/api";
import { beginUserWindowDrag } from "../lib/windowDragSession";
import { startWindowDrag } from "../lib/windowGeometry";

interface TitleBarProps {
  title: string;
}

export function TitleBar({ title }: TitleBarProps) {
  const onDragPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0) {
      return;
    }
    // Pure JS drag — CSS app-region:drag fights startDragging on transparent windows
    // and also skips our dock settle hook.
    beginUserWindowDrag();
    void startWindowDrag().catch((err: unknown) => {
      console.error("window drag failed", err);
    });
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
