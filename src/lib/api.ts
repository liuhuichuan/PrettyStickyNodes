import { invoke } from "@tauri-apps/api/core";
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
