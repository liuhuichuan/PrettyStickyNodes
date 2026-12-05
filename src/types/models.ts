export type ListKind = "daily" | "project";

export interface TodoItem {
  id: string;
  text: string;
  completed: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface Note {
  id: string;
  title: string;
  bodyMarkdown: string;
  createdAt: string;
  updatedAt: string;
}

export type DockSide = "left" | "right";

export interface WindowState {
  x?: number;
  y?: number;
  width: number;
  height: number;
  /** Collapsed edge strip showing list tabs. */
  docked?: boolean;
  dockSide?: DockSide | null;
}

export interface TodoList {
  id: string;
  name: string;
  kind: ListKind;
  archived: boolean;
  items: TodoItem[];
  notes: Note[];
  scrollOffset: number;
  createdAt: string;
  updatedAt: string;
}

export interface AppState {
  schemaVersion: number;
  window: WindowState;
  firstRunSortHintDismissed: boolean;
  launchAtLogin: boolean;
  activeListId: string;
  lists: TodoList[];
}
