import { beforeEach, expect, it, vi } from 'vitest';
import { getArenaSnapshot } from '@/server/arena/snapshot';
import { TIMEFRAME } from '@/stores/hot/hot.types';
import { GET } from './route';

vi.mock('@/server/arena/snapshot', () => ({ getArenaSnapshot: vi.fn() }));
beforeEach(() => vi.clearAllMocks());

it.each(['all_time', 'invalid', ''])('rejects unsupported period %s before scanning Nexus', async (timeframe) => {
  const response = await GET(new Request(`http://localhost/api/arena/snapshot?timeframe=${timeframe}`));
  expect(response.status).toBe(400);
  expect(getArenaSnapshot).not.toHaveBeenCalled();
});

it('passes the selected period to the shared cache', async () => {
  vi.mocked(getArenaSnapshot).mockResolvedValue({ generatedAt: 1, ideas: [] });
  const response = await GET(new Request('http://localhost/api/arena/snapshot?timeframe=this_month'));
  expect(response.status).toBe(200);
  expect(getArenaSnapshot).toHaveBeenCalledWith(TIMEFRAME.THIS_MONTH, undefined, null);
  expect(response.headers.get('Cache-Control')).toContain('s-maxage=60');
});

it('allows all-time history only with a valid selected tag', async () => {
  vi.mocked(getArenaSnapshot).mockResolvedValue({ generatedAt: 1, ideas: [] });
  const response = await GET(new Request('http://localhost/api/arena/snapshot?timeframe=all_time&tag=Bitcoin'));
  expect(response.status).toBe(200);
  expect(getArenaSnapshot).toHaveBeenCalledWith(TIMEFRAME.ALL_TIME, undefined, 'bitcoin');
  vi.mocked(getArenaSnapshot).mockClear();
  const invalid = await GET(new Request('http://localhost/api/arena/snapshot?timeframe=all_time&tag=%20'));
  expect(invalid.status).toBe(400);
  expect(getArenaSnapshot).not.toHaveBeenCalled();
});

it('requires an observer for personal reach and disables shared response caching', async () => {
  const invalid = await GET(new Request('http://localhost/api/arena/snapshot?reach=friends'));
  expect(invalid.status).toBe(400);
  expect(getArenaSnapshot).not.toHaveBeenCalled();
  vi.mocked(getArenaSnapshot).mockResolvedValue({ generatedAt: 1, ideas: [] });
  const observerId = 'a'.repeat(52);
  const response = await GET(new Request(`http://localhost/api/arena/snapshot?reach=friends&observerId=${observerId}`));
  expect(response.status).toBe(200);
  expect(getArenaSnapshot).toHaveBeenCalledWith(TIMEFRAME.THIS_WEEK, { reach: 'friends', observerId }, null);
  expect(response.headers.get('Cache-Control')).toBe('private, no-store');
});

it('normalizes a tag and preserves reach for the scoped snapshot', async () => {
  vi.mocked(getArenaSnapshot).mockResolvedValue({ generatedAt: 1, ideas: [] });
  const observerId = 'a'.repeat(52);
  const params = new URLSearchParams({ tag: ' Bitcoin ', reach: 'friends', observerId, timeframe: 'this_month' });
  const response = await GET(new Request(`http://localhost/api/arena/snapshot?${params}`));
  expect(response.status).toBe(200);
  expect(getArenaSnapshot).toHaveBeenCalledWith(TIMEFRAME.THIS_MONTH, { reach: 'friends', observerId }, 'bitcoin');
  expect(response.headers.get('Cache-Control')).toBe('private, no-store');
});

it.each(['a,b', 'a'.repeat(100), 'bad:tag'])('rejects invalid single tag %s before scanning', async (tag) => {
  const response = await GET(new Request(`http://localhost/api/arena/snapshot?${new URLSearchParams({ tag })}`));
  expect(response.status).toBe(400);
  expect(getArenaSnapshot).not.toHaveBeenCalled();
});
