import { ARENA_SNAPSHOT_VERSION, type ArenaSnapshot, type ArenaSnapshotTimeframe } from '@/libs/arena/dashboard';
import type { ArenaSnapshotScope } from '@/libs/arena/reach';
import { httpResponseToError, safeFetch } from '@/libs/error/error.http';
import { ErrorService } from '@/libs/error/error.types';
import { parseResponseOrThrow } from '@/libs/http/response.utils';
import { nexusQueryClient } from '@/services/nexus/nexus.query-client';
import { TIMEFRAME } from '@/stores/hot/hot.types';

export class ArenaService {
  static fetchSnapshot(
    timeframe: ArenaSnapshotTimeframe = TIMEFRAME.THIS_WEEK,
    scope?: ArenaSnapshotScope,
    topic: string | null = null,
  ): Promise<ArenaSnapshot> {
    return nexusQueryClient.fetchQuery({
      queryKey: [
        'arena',
        'snapshot',
        ARENA_SNAPSHOT_VERSION,
        timeframe,
        scope?.reach ?? 'all',
        scope?.observerId,
        topic,
      ],
      staleTime: 15 * 60 * 1000,
      retry: false,
      queryFn: async () => {
        const params = new URLSearchParams({ timeframe, v: String(ARENA_SNAPSHOT_VERSION) });
        if (scope) {
          params.set('reach', scope.reach);
          params.set('observerId', scope.observerId);
        }
        if (topic) params.set('tag', topic);
        const url = `/api/arena/snapshot?${params}`;
        const response = await safeFetch(
          url,
          { signal: AbortSignal.timeout(30_000) },
          ErrorService.Nexus,
          'fetchArenaSnapshot',
        );
        if (!response.ok) throw httpResponseToError(response, ErrorService.Nexus, 'fetchArenaSnapshot', url);
        return parseResponseOrThrow<ArenaSnapshot>(response, ErrorService.Nexus, 'fetchArenaSnapshot');
      },
    });
  }
}
