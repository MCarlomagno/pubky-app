'use client';

import { useEffect, useState } from 'react';
import { ArenaController } from '@/controllers/arena/arena';
import { ARENA_SNAPSHOT_VERSION, type ArenaSnapshot, type ArenaSnapshotTimeframe } from '@/libs/arena/dashboard';
import { type ArenaReach } from '@/libs/arena/reach';
import { useAuthStore } from '@/stores/auth/auth.store';
import { REACH } from '@/stores/home/home.types';
import { TIMEFRAME } from '@/stores/hot/hot.types';

export function useArenaSnapshot(
  timeframe: ArenaSnapshotTimeframe = TIMEFRAME.THIS_WEEK,
  reach: ArenaReach = REACH.ALL,
  topic: string | null = null,
) {
  const currentUserPubky = useAuthStore((state) => state.currentUserPubky);
  const observerId = reach === REACH.ALL ? undefined : (currentUserPubky ?? undefined);
  const effectiveReach = observerId ? reach : REACH.ALL;
  const key = JSON.stringify([ARENA_SNAPSHOT_VERSION, timeframe, effectiveReach, observerId, topic]);
  const [state, setState] = useState<{
    key: string;
    data?: ArenaSnapshot;
    loading: boolean;
    error: boolean;
  }>({ key, loading: true, error: false });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setState((previous) => ({
      key,
      data: previous.key === key ? previous.data : undefined,
      loading: true,
      error: false,
    }));
    void ArenaController.fetchSnapshot(
      timeframe,
      effectiveReach !== REACH.ALL && observerId ? { reach: effectiveReach, observerId } : undefined,
      topic,
    )
      .then((data) => {
        if (current) setState({ key, data, loading: false, error: false });
      })
      .catch(() => {
        if (current) setState((previous) => ({ ...previous, loading: false, error: true }));
      });
    return () => {
      current = false;
    };
  }, [timeframe, effectiveReach, observerId, topic, key, attempt]);
  // Never show results from a previous period, reach, tag or account under the selected filters.
  const view = state.key === key ? state : { data: undefined, loading: true, error: false };
  return { data: view.data, loading: view.loading, error: view.error, retry: () => setAttempt((value) => value + 1) };
}
