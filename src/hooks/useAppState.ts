import { useCallback, useEffect, useMemo, useState } from "react";
import { loadState, saveState } from "../lib/api";
import type { AppState, TodoList } from "../types/models";

export function useAppState() {
  const [state, setState] = useState<AppState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const next = await loadState();
        if (!cancelled) {
          setState(next);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const persist = useCallback(async (next: AppState) => {
    setState(next);
    await saveState(next);
  }, []);

  const activeList = useMemo<TodoList | null>(() => {
    if (!state) return null;
    return (
      state.lists.find((list) => list.id === state.activeListId && !list.archived) ??
      state.lists.find((list) => list.kind === "daily") ??
      null
    );
  }, [state]);

  const visibleLists = useMemo(() => {
    if (!state) return [];
    return state.lists.filter((list) => !list.archived);
  }, [state]);

  return {
    state,
    activeList,
    visibleLists,
    loading,
    error,
    persist,
    setState,
  };
}
