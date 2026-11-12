'use client';

import { useEffect, useState } from 'react';
import { GraphController } from '@/controllers/graph/graph';
import type { GraphFriendships } from '@/libs/graph/graph.types';

/** Public pair data uses Nexus's query cache, never the viewer-relative Dexie rows. */
export function useArenaFriendships(userIds: string[]) {
  const key = JSON.stringify([...new Set(userIds)].sort());
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<(GraphFriendships & { key: string }) | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void GraphController.fetchFriendships(JSON.parse(key) as string[], controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ ...data, key });
      },
      () => {
        if (!controller.signal.aborted) setResult({ key, pairs: [], incomplete: true });
      },
    );
    return () => {
      controller.abort();
    };
  }, [key, attempt]);
  const current = result?.key === key ? result : null;
  return {
    pairs: current?.pairs ?? [],
    error: current?.incomplete ?? false,
    retry: () => setAttempt((value) => value + 1),
  };
}
