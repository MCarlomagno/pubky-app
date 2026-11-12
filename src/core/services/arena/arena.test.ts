import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nexusQueryClient } from '@/services/nexus/nexus.query-client';
import { TIMEFRAME } from '@/stores/hot/hot.types';
import { ArenaService } from './arena';

beforeEach(() => nexusQueryClient.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  nexusQueryClient.clear();
});

describe('ArenaService weekly snapshots', () => {
  it('recovers after HTTP failure and coalesces/reuses a successful request', async () => {
    const snapshot = { generatedAt: 1, ideas: [] };
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({}, { status: 503 }))
      .mockResolvedValueOnce(Response.json(snapshot));
    vi.stubGlobal('fetch', fetch);
    await expect(ArenaService.fetchSnapshot()).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
    const results = await Promise.all([ArenaService.fetchSnapshot(), ArenaService.fetchSnapshot()]);
    expect(results).toEqual([snapshot, snapshot]);
    await expect(ArenaService.fetchSnapshot()).resolves.toEqual(snapshot);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('does not cache malformed JSON as a successful result', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response('not json'))
      .mockResolvedValueOnce(Response.json({ generatedAt: 2, ideas: [] }));
    vi.stubGlobal('fetch', fetch);
    await expect(ArenaService.fetchSnapshot()).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
    await expect(ArenaService.fetchSnapshot()).resolves.toEqual({ generatedAt: 2, ideas: [] });
  });
});

it('coalesces matching periods while caching different periods separately', async () => {
  const fetch = vi
    .fn()
    .mockImplementation((url: string) =>
      Promise.resolve(Response.json({ generatedAt: url.includes('this_month') ? 30 : 7, ideas: [] })),
    );
  vi.stubGlobal('fetch', fetch);
  const results = await Promise.all([
    ArenaService.fetchSnapshot(TIMEFRAME.THIS_WEEK),
    ArenaService.fetchSnapshot(TIMEFRAME.THIS_WEEK),
    ArenaService.fetchSnapshot(TIMEFRAME.THIS_MONTH),
    ArenaService.fetchSnapshot(TIMEFRAME.THIS_MONTH),
  ]);
  expect(results.map((result) => result.generatedAt)).toEqual([7, 7, 30, 30]);
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('isolates snapshot caches by observer and reach', async () => {
  const fetch = vi.fn().mockImplementation(() => Promise.resolve(Response.json({ generatedAt: 1, ideas: [] })));
  vi.stubGlobal('fetch', fetch);
  const scope = { reach: 'friends' as const, observerId: 'a'.repeat(52) };
  await ArenaService.fetchSnapshot(TIMEFRAME.THIS_WEEK, scope);
  await ArenaService.fetchSnapshot(TIMEFRAME.THIS_WEEK, scope);
  await ArenaService.fetchSnapshot(TIMEFRAME.THIS_WEEK, { ...scope, observerId: 'b'.repeat(52) });
  await ArenaService.fetchSnapshot(TIMEFRAME.THIS_WEEK, { ...scope, reach: 'following' });
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(fetch.mock.calls[0][0]).toContain(`reach=friends&observerId=${scope.observerId}`);
});

it('isolates and coalesces snapshots by tag as well as timeframe and reach', async () => {
  const fetch = vi.fn().mockImplementation((url: string) =>
    Promise.resolve(
      Response.json({
        generatedAt: new URL(url, 'http://localhost').searchParams.get('tag') === 'bitcoin' ? 1 : 2,
        ideas: [],
      }),
    ),
  );
  vi.stubGlobal('fetch', fetch);
  const results = await Promise.all([
    ArenaService.fetchSnapshot(TIMEFRAME.THIS_MONTH, undefined, 'bitcoin'),
    ArenaService.fetchSnapshot(TIMEFRAME.THIS_MONTH, undefined, 'bitcoin'),
    ArenaService.fetchSnapshot(TIMEFRAME.THIS_MONTH, undefined, 'pubky'),
    ArenaService.fetchSnapshot(TIMEFRAME.THIS_MONTH),
  ]);
  expect(results.map(({ generatedAt }) => generatedAt)).toEqual([1, 1, 2, 2]);
  expect(fetch).toHaveBeenCalledTimes(3);
});
