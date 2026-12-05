import {
  isTauriRuntime,
  readOuterLogicalBounds,
} from "./windowGeometry";

type SettledListener = () => void;

/** Armed by title-bar / dock-strip drag; consumed when a move-settle arrives. */
let armedForDockEval = false;
let watchGeneration = 0;
const settledListeners = new Set<SettledListener>();

const POLL_MS = 50;
const STABLE_NEEDED = 4;
const MAX_POLLS = 400;

/** Call when the user starts dragging the window (title bar / dock strip). */
export function beginUserWindowDrag(): void {
  armedForDockEval = true;
  watchGeneration += 1;
  const generation = watchGeneration;
  // Backup poll if Rust move events are missed; webview may freeze during OS drag.
  void watchUntilSettled(generation);
}

/** True once per user drag session; false for programmatic moves. */
export function consumeDockArm(): boolean {
  if (!armedForDockEval) {
    return false;
  }
  armedForDockEval = false;
  return true;
}

export function subscribeWindowDragSettled(listener: SettledListener): () => void {
  settledListeners.add(listener);
  return () => {
    settledListeners.delete(listener);
  };
}

function emitSettled(): void {
  for (const listener of settledListeners) {
    listener();
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

async function watchUntilSettled(generation: number): Promise<void> {
  if (!isTauriRuntime()) {
    return;
  }

  let last = await readOuterLogicalBounds();
  let moved = false;
  let stableCount = 0;

  for (let i = 0; i < MAX_POLLS; i++) {
    if (generation !== watchGeneration) {
      return;
    }
    await sleep(POLL_MS);
    if (generation !== watchGeneration) {
      return;
    }

    const next = await readOuterLogicalBounds();
    if (!next) {
      continue;
    }

    if (!last || next.x !== last.x || next.y !== last.y) {
      moved = true;
      stableCount = 0;
      last = next;
      continue;
    }

    if (!moved) {
      continue;
    }

    stableCount += 1;
    if (stableCount >= STABLE_NEEDED) {
      if (generation === watchGeneration) {
        emitSettled();
      }
      return;
    }
  }

  if (generation === watchGeneration && moved) {
    emitSettled();
  }
}
