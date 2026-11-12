import { NextResponse } from 'next/server';
import { handleApiError } from '@/libs/api/route-error-handler';
import { getArenaSnapshot } from '@/server/arena/snapshot';

export async function GET() {
  try {
    return NextResponse.json(await getArenaSnapshot(), {
      headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
    });
  } catch (error) {
    return handleApiError(error, 'api.arena.weekly.GET');
  }
}
