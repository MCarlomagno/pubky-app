import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handleApiError } from '@/libs/api/route-error-handler';
import { ARENA_SNAPSHOT_TIMEFRAMES } from '@/libs/arena/dashboard';
import { canonicalizeTagLabel, isPubkyIdentifier, isValidTagLabel } from '@/libs/utils/utils';
import { getArenaSnapshot } from '@/server/arena/snapshot';
import { TIMEFRAME } from '@/stores/hot/hot.types';

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const timeframe = z.enum(ARENA_SNAPSHOT_TIMEFRAMES).safeParse(params.get('timeframe') ?? TIMEFRAME.THIS_WEEK);
  if (!timeframe.success) return NextResponse.json({ error: 'Unsupported timeframe.' }, { status: 400 });
  const reach = z.enum(['all', 'network', 'following', 'friends']).safeParse(params.get('reach') ?? 'all');
  if (!reach.success) return NextResponse.json({ error: 'Unsupported reach.' }, { status: 400 });
  const observer = z.string().refine(isPubkyIdentifier).safeParse(params.get('observerId'));
  if (reach.data !== 'all' && !observer.success)
    return NextResponse.json({ error: 'A valid public key is required for this reach.' }, { status: 400 });
  const topic = canonicalizeTagLabel(params.get('tag') ?? '') || null;
  if (topic !== null && !isValidTagLabel(topic)) return NextResponse.json({ error: 'Invalid tag.' }, { status: 400 });
  if (timeframe.data === TIMEFRAME.ALL_TIME && !topic)
    return NextResponse.json({ error: 'Select a tag to view all-time rankings.' }, { status: 400 });
  const scope = reach.data !== 'all' && observer.success ? { reach: reach.data, observerId: observer.data } : undefined;
  try {
    return NextResponse.json(await getArenaSnapshot(timeframe.data, scope, topic), {
      headers: { 'Cache-Control': scope ? 'private, no-store' : 'public, s-maxage=60, stale-while-revalidate=300' },
    });
  } catch (error) {
    return handleApiError(error, 'api.arena.snapshot.GET');
  }
}
