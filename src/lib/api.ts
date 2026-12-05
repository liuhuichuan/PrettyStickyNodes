import { invoke } from "@tauri-apps/api/core";
import type { DockSide } from "../domain/dock";
import type { AppState } from "../types/models";

export async function loadState(): Promise<AppState> {
  return invoke<AppState>("load_state");
}

export async function saveState(state: AppState): Promise<void> {
  return invoke("save_state", { next: state });
}

export async function hideToTray(): Promise<void> {
  return invoke("hide_to_tray");
}

export async function showMainWindow(): Promise<void> {
  return invoke("show_main_window");
}

export interface DockEval {
  side: DockSide | null;
  x: number;
  y: number;
  width: number;
  height: number;
}

export async function evaluateDockEdge(): Promise<DockEval> {
  return invoke<DockEval>("evaluate_dock_edge");
}

export async function applyDockStrip(
  side: DockSide,
  preferredHeight?: number,
): Promise<DockEval> {
  return invoke<DockEval>("apply_dock_strip", {
    side,
    preferredHeight: preferredHeight ?? null,
  });
}

export async function applyUndockNearSide(
  side: DockSide,
  widthLogical: number,
  heightLogical: number,
): Promise<DockEval> {
  return invoke<DockEval>("apply_undock_near_side", {
    side,
    widthLogical,
    heightLogical,
  });
}

export async function setDockMoveIgnore(ignore: boolean): Promise<void> {
  return invoke("set_dock_move_ignore", { ignore });
}

export const WINDOW_MOVED_SETTLED_EVENT = "psn-window-moved-settled";
