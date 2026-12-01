import type { AppState } from "../types/models";

export function setLaunchAtLogin(state: AppState, enabled: boolean): AppState {
  if (state.launchAtLogin === enabled) {
    return state;
  }
  return {
    ...state,
    launchAtLogin: enabled,
  };
}
