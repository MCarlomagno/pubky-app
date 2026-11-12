import { UserStreamReach } from '@/services/nexus/nexus.types';
import { REACH } from '@/stores/home/home.types';

export const ARENA_REACH_OPTIONS = [
  { value: REACH.ALL, hotReach: undefined },
  { value: REACH.NETWORK, hotReach: UserStreamReach.WOT },
  { value: REACH.FOLLOWING, hotReach: UserStreamReach.FOLLOWING },
  { value: REACH.FRIENDS, hotReach: UserStreamReach.FRIENDS },
] as const;

export type ArenaReach = (typeof ARENA_REACH_OPTIONS)[number]['value'];
export type ArenaSnapshotScope = { reach: Exclude<ArenaReach, 'all'>; observerId: string };
