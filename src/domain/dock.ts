export type DockSide = "left" | "right";

export interface DockRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const DOCK_EDGE_THRESHOLD_PX = 56;
export const DOCK_STRIP_WIDTH = 72;
export const DEFAULT_WINDOW_WIDTH = 520;
export const DEFAULT_WINDOW_HEIGHT = 420;
/** Compact vertical tab row used when sizing the dock strip. */
export const DOCK_TAB_ROW_PX = 56;
const DOCK_STRIP_CHROME_PX = 36; // handle + padding
const DOCK_TAB_GAP_PX = 6;

/** Height that fits every dock tab (capped later by monitor work area in Rust). */
export function dockStripHeightForTabCount(tabCount: number): number {
  const n = Math.max(1, Math.floor(tabCount));
  return (
    DOCK_STRIP_CHROME_PX +
    n * DOCK_TAB_ROW_PX +
    Math.max(0, n - 1) * DOCK_TAB_GAP_PX
  );
}

/** Left/right edge only; top/bottom never dock. */
export function detectDockSide(
  win: DockRect,
  monitor: DockRect,
  thresholdPx = DOCK_EDGE_THRESHOLD_PX,
): DockSide | null {
  const distLeft = win.x - monitor.x;
  const distRight = monitor.x + monitor.width - (win.x + win.width);

  const nearLeft = distLeft <= thresholdPx;
  const nearRight = distRight <= thresholdPx;
  if (!nearLeft && !nearRight) {
    return null;
  }
  if (nearLeft && nearRight) {
    return distLeft <= distRight ? "left" : "right";
  }
  return nearLeft ? "left" : "right";
}

export function collapsedDockBounds(
  side: DockSide,
  monitor: DockRect,
  preferredHeight = DEFAULT_WINDOW_HEIGHT,
  stripWidth = DOCK_STRIP_WIDTH,
): DockRect {
  const maxHeight = Math.max(160, monitor.height - 24);
  const height = Math.min(Math.max(preferredHeight, 200), maxHeight);
  const y = clamp(
    monitor.y + Math.round((monitor.height - height) / 2),
    monitor.y,
    monitor.y + monitor.height - height,
  );
  const x = side === "left" ? monitor.x : monitor.x + monitor.width - stripWidth;
  return { x, y, width: stripWidth, height };
}

export function expandedBoundsNearDock(
  side: DockSide,
  monitor: DockRect,
  saved: { width?: number; height?: number; y?: number },
): DockRect {
  const width = Math.min(
    Math.max(saved.width ?? DEFAULT_WINDOW_WIDTH, 320),
    monitor.width - 16,
  );
  const height = Math.min(
    Math.max(saved.height ?? DEFAULT_WINDOW_HEIGHT, 240),
    monitor.height - 16,
  );
  const y = clamp(
    saved.y ?? monitor.y + Math.round((monitor.height - height) / 2),
    monitor.y,
    monitor.y + monitor.height - height,
  );
  const x =
    side === "left"
      ? monitor.x + 8
      : monitor.x + monitor.width - width - 8;
  return { x, y, width, height };
}

export function isWindowDocked(window: {
  docked?: boolean;
  dockSide?: DockSide | null;
}): window is { docked: true; dockSide: DockSide } {
  return Boolean(window.docked && (window.dockSide === "left" || window.dockSide === "right"));
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}
