import {
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import { clampMenuPosition } from "../domain/menuPosition";

interface ContextMenuProps {
  x: number;
  y: number;
  label?: string;
  className?: string;
  children: ReactNode;
  onClick?: (event: ReactMouseEvent<HTMLDivElement>) => void;
}

export function ContextMenu({
  x,
  y,
  label,
  className = "task-menu",
  children,
  onClick,
}: ContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x, y });

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) {
      setPos({ x, y });
      return;
    }
    const rect = node.getBoundingClientRect();
    setPos(
      clampMenuPosition(
        { x, y },
        { width: rect.width, height: rect.height },
        { width: window.innerWidth, height: window.innerHeight },
      ),
    );
  }, [x, y]);

  return (
    <div
      ref={ref}
      className={className}
      role="menu"
      aria-label={label}
      style={{ top: pos.y, left: pos.x }}
      onClick={onClick}
    >
      {children}
    </div>
  );
}
