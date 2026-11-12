import type { ArenaSnapshotTimeframe } from '@/libs/arena/dashboard';
import type { ArenaSnapshotScope } from '@/libs/arena/reach';
import { ArenaService } from '@/services/arena/arena';
import { TIMEFRAME } from '@/stores/hot/hot.types';

export class ArenaApplication {
  static fetchSnapshot(
    timeframe: ArenaSnapshotTimeframe = TIMEFRAME.THIS_WEEK,
    scope?: ArenaSnapshotScope,
    topic: string | null = null,
  ) {
    return ArenaService.fetchSnapshot(timeframe, scope, topic);
  }
}
