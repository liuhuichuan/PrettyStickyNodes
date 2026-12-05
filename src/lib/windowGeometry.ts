import { getCurrentWindow } from "@tauri-apps/api/window";
import type { DockRect } from "../domain/dock";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function readOuterLogicalBounds(): Promise<DockRect | null> {
  if (!isTauriRuntime()) return null;
  try {
    const win = getCurrentWindow();
    const scale = await win.scaleFactor();
    const pos = (await win.outerPosition()).toLogical(scale);
    const size = (await win.outerSize()).toLogical(scale);
    return {
      x: Math.round(pos.x),
      y: Math.round(pos.y),
      width: Math.round(size.width),
      height: Math.round(size.height),
    };
  } catch (err) {
    console.error("readOuterLogicalBounds failed", err);
    return null;
  }
}

export async function startWindowDrag(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().startDragging();
}
