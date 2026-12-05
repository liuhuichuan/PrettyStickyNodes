import { listen } from "@tauri-apps/api/event";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_WINDOW_HEIGHT,
  DEFAULT_WINDOW_WIDTH,
  dockStripHeightForTabCount,
  isWindowDocked,
  type DockSide,
} from "../domain/dock";
import { activeLists } from "../domain/lists";
import {
  applyDockStrip,
  applyUndockNearSide,
  evaluateDockEdge,
  setDockMoveIgnore,
  WINDOW_MOVED_SETTLED_EVENT,
} from "../lib/api";
import {
  consumeDockArm,
  subscribeWindowDragSettled,
} from "../lib/windowDragSession";
import { isTauriRuntime } from "../lib/windowGeometry";
import type { AppState } from "../types/models";

function stripHeightForState(state: AppState): number {
  return dockStripHeightForTabCount(activeLists(state.lists).length);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

async function withProgrammaticMove<T>(fn: () => Promise<T>): Promise<T> {
  try {
    await setDockMoveIgnore(true);
  } catch {
    // Older binary without the command — continue anyway.
  }
  try {
    return await fn();
  } finally {
    // Keep ignore long enough that expand/collapse move-settle cannot re-dock.
    await sleep(400);
    try {
      await setDockMoveIgnore(false);
    } catch {
      // ignore
    }
  }
}

export function useEdgeDock(
  state: AppState | null,
  persist: (next: AppState) => Promise<void>,
) {
  const restoredRef = useRef(false);
  const stateRef = useRef(state);
  const settlingRef = useRef(false);
  /** Covers the webview while OS window size changes (dock or undock). */
  const [morphing, setMorphing] = useState(false);
  stateRef.current = state;

  const onWindowDragSettled = useCallback(async () => {
    if (settlingRef.current) return;
    const current = stateRef.current;
    if (!current) return;

    settlingRef.current = true;
    try {
      let evaluation;
      try {
        evaluation = await evaluateDockEdge();
      } catch (err) {
        console.error("evaluateDockEdge failed", err);
        return;
      }

      const side = evaluation.side;
      if (side) {
        const freeWidth = Math.max(
          current.window.width || DEFAULT_WINDOW_WIDTH,
          DEFAULT_WINDOW_WIDTH,
        );
        const freeHeight = Math.max(
          current.window.height || DEFAULT_WINDOW_HEIGHT,
          DEFAULT_WINDOW_HEIGHT,
        );

        // Hide full UI before shrinking — otherwise SideTabs flash in the strip (fig.1).
        setMorphing(true);
        try {
          await withProgrammaticMove(async () => {
            await applyDockStrip(side, stripHeightForState(current));
          });
          await persist({
            ...current,
            window: {
              ...current.window,
              width: freeWidth,
              height: freeHeight,
              docked: true,
              dockSide: side,
            },
          });
        } catch (err) {
          console.error("applyDockStrip failed", err);
        } finally {
          setMorphing(false);
        }
        return;
      }

      if (isWindowDocked(current.window)) {
        const sideWas: DockSide = current.window.dockSide;
        const freeWidth = Math.max(
          current.window.width || DEFAULT_WINDOW_WIDTH,
          DEFAULT_WINDOW_WIDTH,
        );
        const freeHeight = Math.max(
          current.window.height || DEFAULT_WINDOW_HEIGHT,
          DEFAULT_WINDOW_HEIGHT,
        );
        setMorphing(true);
        try {
          await withProgrammaticMove(async () =>
            applyUndockNearSide(sideWas, freeWidth, freeHeight),
          );
          await persist({
            ...current,
            window: {
              ...current.window,
              width: freeWidth,
              height: freeHeight,
              docked: false,
              dockSide: null,
            },
          });
        } catch (err) {
          console.error("undock after drag failed", err);
        } finally {
          setMorphing(false);
        }
      }
    } finally {
      settlingRef.current = false;
    }
  }, [persist]);

  useEffect(() => {
    if (!isTauriRuntime()) return;

    let cancelled = false;
    let unlisten: (() => void) | undefined;

    const runIfUserDrag = () => {
      // Only dock/undock after a real user drag — ignore programmatic expand moves.
      if (!consumeDockArm()) {
        return;
      }
      void onWindowDragSettled();
    };

    const unsubscribePoll = subscribeWindowDragSettled(runIfUserDrag);

    void listen(WINDOW_MOVED_SETTLED_EVENT, runIfUserDrag).then((fn) => {
      if (cancelled) {
        fn();
        return;
      }
      unlisten = fn;
    });

    return () => {
      cancelled = true;
      unsubscribePoll();
      unlisten?.();
    };
  }, [onWindowDragSettled]);

  useEffect(() => {
    if (!state || restoredRef.current || !isTauriRuntime()) return;
    restoredRef.current = true;

    void (async () => {
      const win = state.window;
      if (!isWindowDocked(win)) return;
      const side: DockSide = win.dockSide;
      try {
        await withProgrammaticMove(async () => {
          await applyDockStrip(side, stripHeightForState(state));
        });
      } catch (err) {
        console.error("restore dock strip failed", err);
      }
    })();
  }, [state]);

  const expandFromDock = useCallback(
    async (listId: string) => {
      const current = stateRef.current;
      if (!current) {
        console.warn("expandFromDock skipped", current);
        return;
      }
      const win = current.window;
      if (!isWindowDocked(win)) {
        console.warn("expandFromDock skipped", win);
        return;
      }

      const side: DockSide = win.dockSide;
      const freeWidth = Math.max(
        current.window.width || DEFAULT_WINDOW_WIDTH,
        DEFAULT_WINDOW_WIDTH,
      );
      const freeHeight = Math.max(
        current.window.height || DEFAULT_WINDOW_HEIGHT,
        DEFAULT_WINDOW_HEIGHT,
      );

      setMorphing(true);
      try {
        await withProgrammaticMove(async () => {
          await applyUndockNearSide(side, freeWidth, freeHeight);
        });
        await persist({
          ...current,
          activeListId: listId,
          window: {
            ...current.window,
            width: freeWidth,
            height: freeHeight,
            docked: false,
            dockSide: null,
          },
        });
      } catch (err) {
        console.error("expandFromDock failed", err);
      } finally {
        setMorphing(false);
      }
    },
    [persist],
  );

  return {
    expandFromDock,
    morphing,
  };
}
