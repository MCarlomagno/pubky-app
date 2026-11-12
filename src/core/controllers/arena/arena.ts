import { ArenaApplication } from '@/application/arena/arena';
import type { ArenaSnapshotTimeframe } from '@/libs/arena/dashboard';
import type { ArenaSnapshotScope } from '@/libs/arena/reach';
import { TIMEFRAME } from '@/stores/hot/hot.types';

export class ArenaController {
  static fetchSnapshot(
    timeframe: ArenaSnapshotTimeframe = TIMEFRAME.THIS_WEEK,
    scope?: ArenaSnapshotScope,
    topic: string | null = null,
  ) {
    return ArenaApplication.fetchSnapshot(timeframe, scope, topic);
  }
}
