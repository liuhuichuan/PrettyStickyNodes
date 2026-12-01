export type MenuPoint = { x: number; y: number };

export function clampMenuPosition(
  point: MenuPoint,
  menuSize: { width: number; height: number },
  viewport: { width: number; height: number },
  padding = 8,
): MenuPoint {
  const maxLeft = Math.max(padding, viewport.width - menuSize.width - padding);
  const maxTop = Math.max(padding, viewport.height - menuSize.height - padding);

  return {
    x: Math.min(Math.max(point.x, padding), maxLeft),
    y: Math.min(Math.max(point.y, padding), maxTop),
  };
}
