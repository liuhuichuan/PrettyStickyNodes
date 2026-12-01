import { hideToTray } from "../lib/api";

interface TitleBarProps {
  title: string;
}

export function TitleBar({ title }: TitleBarProps) {
  return (
    <header className="title-bar" data-tauri-drag-region>
      <h1 className="title-bar__title" data-tauri-drag-region>
        {title}
      </h1>
      <button
        type="button"
        className="title-bar__close"
        aria-label="Hide to tray"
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
