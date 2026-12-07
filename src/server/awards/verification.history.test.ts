// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { fakeOwner } from 'pubky-social-specs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AWARD_CHECK_INTERVAL_MS, type AwardReceipt } from '@/libs/awards/awards';
import { AwardLedger } from './ledger';
import { verifyAutomatic } from './verification';

vi.mock('@synonymdev/pubky', () => ({ Client: class {}, Pubky: {} }));
vi.mock('@/libs/error/error.factories', () => ({
  Err: { client: (_: string, message: string) => ({ message }), server: (_: string, message: string) => ({ message }) },
}));

const user = fakeOwner(1);
const other = fakeOwner(2);
const uri = (owner: string, id: string) => `pubky://${owner}/pub/pubky.app/posts/${id}`;
function post(id: string, owner = user, parent: string | null = null) {
  return {
    details: { author: owner, uri: uri(owner, id), content: 'Public activity', kind: 'short', deleted: false },
    relationships: { replied: parent, reposted: null as string | null },
    counts: { replies: 0 },
    tags: [] as { label: string }[],
  };
}
type Post = ReturnType<typeof post>;
let ledger: AwardLedger;
beforeEach(() => {
  ledger = new AwardLedger(':memory:');
});
afterEach(() => {
  ledger.db.close();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function earned(badges: Array<'contender' | 'conversation-starter' | 'explorer'>) {
  const receipts: AwardReceipt[] = badges.map((badge) => ({
    version: 1,
    id: randomUUID(),
    badge,
    source: 'arena',
    method: 'automatic',
    issuer: ledger.issuer,
    recipient: user,
    issuedAt: 1,
    reason: 'Verified activity',
    definitionVersion: 1,
  }));
  ledger.commit(user, { version: 1, id: randomUUID(), createdAt: 1, action: 'check' }, receipts, 1);
}

function activity(originals: Post[], replies: Post[] = [], roots: Post[] = []) {
  const byId = new Map(
    [...originals, ...replies, ...roots].map((p) => [`${p.details.author}:${p.details.uri.split('/').pop()}`, p]),
  );
  const streams = new Map<string, string[]>([
    ['author', originals.map((p) => `${user}:${p.details.uri.split('/').pop()}`)],
    ['author_replies', replies.map((p) => `${user}:${p.details.uri.split('/').pop()}`)],
  ]);
  const requests: URL[] = [];
  const batches: string[][] = [];
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    const address = new URL(url);
    requests.push(address);
    if (address.pathname.endsWith('/counts')) return Response.json({ tagged: 3 });
    if (address.pathname.endsWith('/keys')) {
      expect(address.searchParams.get('sorting')).toBe('timeline');
      expect(address.searchParams.get('limit')).toBe('50');
      const source = address.searchParams.get('source')!;
      const ids = streams.get(source === 'post_replies' ? address.searchParams.get('post_id')! : source) ?? [];
      // Scores deliberately differ from post timestamps/IDs: use only the returned cursor.
      const start = address.searchParams.get('start');
      const offset = start === null ? 0 : 100_000 - Number(start);
      const page = ids.slice(offset, offset + 50);
      return Response.json({ post_keys: page, last_post_score: page.length ? 100_000 - offset - page.length : null });
    }
    if (address.pathname.endsWith('/by_ids')) {
      const { post_ids: ids } = JSON.parse(String(init?.body)) as { post_ids: string[] };
      batches.push(ids);
      expect(ids.length).toBeLessThanOrEqual(50);
      return Response.json(ids.flatMap((id) => (byId.has(id) ? [byId.get(id)] : [])));
    }
    const parts = address.pathname.split('/');
    const found = byId.get(`${parts.at(-2)}:${parts.at(-1)}`);
    return found ? Response.json(found) : new Response(null, { status: 503 });
  });
  vi.stubGlobal('fetch', fetcher);
  return { streams, requests, batches, byId, fetcher };
}

function responders() {
  return ['c', 'd', 'e', 'f', 'g'].map((letter) => `${letter.repeat(52)}:reply`);
}
function conversations() {
  return Array.from({ length: 5 }, (_, i) => {
    const root = post(`root${i}`, other);
    root.tags = [{ label: `topic${i}` }];
    return root;
  });
}

describe('complete achievement history', () => {
  it('finds all three achievements beyond the first two pages of activity', async () => {
    const originals = Array.from({ length: 103 }, (_, i) => post(`p${i}`));
    originals.slice(0, 100).forEach((p) => {
      p.relationships.reposted = uri(other, 'repost');
    });
    originals[102].counts.replies = 5;
    const roots = conversations();
    const replies = Array.from({ length: 105 }, (_, i) => post(`r${i}`, user, roots[i % 5].details.uri));
    replies.slice(0, 100).forEach((p) => {
      p.details.deleted = true;
    });
    const api = activity(originals, replies, roots);
    api.streams.set('p102', responders());
    const result = await verifyAutomatic(user, ledger);
    expect(result.receipts.map((r) => r.badge)).toEqual(['contender', 'conversation-starter', 'explorer']);
    expect(result.progress).toEqual({
      contender: { posts: 3, replies: 3, tags: 3 },
      'conversation-starter': 5,
      explorer: 5,
    });
    for (const source of ['author', 'author_replies'])
      expect(
        api.requests.filter((r) => r.searchParams.get('source') === source).map((r) => r.searchParams.get('start')),
      ).toEqual([null, '99950', '99900']);
  });

  it('stops after the first page of each history once all achievements qualify', async () => {
    const originals = Array.from({ length: 120 }, (_, i) => post(`p${i}`));
    originals[0].counts.replies = 5;
    const roots = conversations();
    const replies = Array.from({ length: 120 }, (_, i) => post(`r${i}`, user, roots[i % 5].details.uri));
    const api = activity(originals, replies, roots);
    api.streams.set('p0', responders());
    expect((await verifyAutomatic(user, ledger)).receipts).toHaveLength(3);
    expect(api.requests.filter((r) => r.searchParams.has('start'))).toEqual([]);
    expect(api.batches.map((ids) => ids.length)).toEqual([50, 50]);
    expect(api.requests.filter((r) => r.pathname.startsWith('/v1/post/'))).toHaveLength(5);
  });

  it('scans more than ten Catalyst candidates and paginates repeated responders', async () => {
    earned(['contender', 'explorer']);
    const originals = Array.from({ length: 13 }, (_, i) => post(`p${i}`));
    originals.forEach((p) => {
      p.counts.replies = 55;
    });
    const api = activity(originals);
    for (let i = 0; i < 12; i++) api.streams.set(`p${i}`, [`${other}:reply`]);
    api.streams.set('p12', [
      ...Array.from({ length: 50 }, (_, i) => `${other}:repeat${i}`),
      `${user}:self`,
      ...responders().slice(0, 4),
    ]);
    const result = await verifyAutomatic(user, ledger);
    expect(result.progress['conversation-starter']).toBe(5);
    expect(result.receipts[0].evidence).toContain(`${user}:p12`);
    expect(
      api.requests.filter((r) => r.searchParams.get('post_id') === 'p12').map((r) => r.searchParams.get('start')),
    ).toEqual([null, '99950']);
    expect(
      api.requests.some((r) => r.searchParams.get('source') === 'author_replies' || r.pathname.endsWith('/counts')),
    ).toBe(false);
  });

  it('uses the best original post across the entire history for partial progress', async () => {
    earned(['contender', 'explorer']);
    const originals = Array.from({ length: 101 }, (_, i) => post(`p${i}`));
    originals[0].counts.replies = 1;
    originals[100].counts.replies = 3;
    const api = activity(originals);
    api.streams.set('p0', [`${other}:first`]);
    api.streams.set('p100', [`${other}:first`, `${other}:second`, `${'c'.repeat(52)}:third`]);
    const result = await verifyAutomatic(user, ledger);
    expect(result.progress['conversation-starter']).toBe(2);
    expect(result.receipts).toEqual([]);
    expect(api.requests.filter((r) => r.searchParams.get('source') === 'author')).toHaveLength(3);
  });

  it('follows deeper conversations without a depth cutoff and safely handles cycles', async () => {
    earned(['contender', 'conversation-starter']);
    const roots = conversations();
    const chain = Array.from({ length: 12 }, (_, i) =>
      post(`nested${i}`, other, i === 11 ? roots[0].details.uri : uri(other, `nested${i + 1}`)),
    );
    const cycle = post('cycle', other, uri(other, 'cycle'));
    const replies = [
      post('loop', user, cycle.details.uri),
      post('deep', user, chain[0].details.uri),
      ...roots.slice(1).map((root, i) => post(`r${i}`, user, root.details.uri)),
    ];
    const api = activity([], replies, [...roots, ...chain, cycle]);
    const result = await verifyAutomatic(user, ledger);
    expect(result.receipts.map((r) => r.badge)).toEqual(['explorer']);
    expect(api.requests.some((r) => r.searchParams.get('source') === 'author')).toBe(false);
  });

  it('does no Nexus work when all automatic achievements have already been earned', async () => {
    earned(['contender', 'conversation-starter', 'explorer']);
    const api = activity([]);
    expect((await verifyAutomatic(user, ledger)).receipts).toEqual([]);
    expect(api.fetcher).not.toHaveBeenCalled();
  });

  it('deduplicates overlapping pages without inflating progress', async () => {
    earned(['contender', 'explorer']);
    const original = post('p');
    original.counts.replies = 52;
    const api = activity([original]);
    const first = Array.from({ length: 50 }, (_, i) => `${other}:r${i}`);
    api.streams.set('p', [...first, first[49], `${'c'.repeat(52)}:new`]);
    expect((await verifyAutomatic(user, ledger)).progress['conversation-starter']).toBe(2);
  });

  it.each(['missing cursor', 'repeated cursor', 'missing hydration', 'older page unavailable'])(
    'rejects an incomplete scan: %s',
    async (failure) => {
      earned(['contender', 'explorer']);
      const originals = Array.from({ length: 100 }, (_, i) => post(`p${i}`));
      const api = activity(originals);
      const fetchPage = api.fetcher.getMockImplementation()!;
      api.fetcher.mockImplementation(async (url, init) => {
        const address = new URL(url);
        const response = await fetchPage(url, init);
        if (address.pathname.endsWith('/keys')) {
          if (failure === 'older page unavailable' && address.searchParams.has('start'))
            return new Response(null, { status: 503 });
          const page = await response.json();
          if (failure === 'missing cursor') page.last_post_score = null;
          if (failure === 'repeated cursor') page.last_post_score = 99950;
          return Response.json(page);
        }
        if (failure === 'missing hydration' && address.pathname.endsWith('/by_ids')) return Response.json([]);
        return response;
      });
      await expect(verifyAutomatic(user, ledger)).rejects.toBeDefined();
      expect(ledger.snapshot(user).progress).toBeUndefined();
    },
  );

  it('enforces the same one-hour cooldown on the server', async () => {
    const checkedAt = Date.now();
    ledger.commit(user, { version: 1, id: randomUUID(), createdAt: checkedAt, action: 'check' }, [], checkedAt, {
      contender: { posts: 0, replies: 0, tags: 0 },
      'conversation-starter': 0,
      explorer: 0,
    });
    const api = activity([]);
    const clock = vi.spyOn(Date, 'now').mockReturnValue(checkedAt + AWARD_CHECK_INTERVAL_MS - 1);
    await expect(verifyAutomatic(user, ledger)).rejects.toMatchObject({ message: expect.stringContaining('one hour') });
    expect(api.fetcher).not.toHaveBeenCalled();
    clock.mockReturnValue(checkedAt + AWARD_CHECK_INTERVAL_MS);
    await expect(verifyAutomatic(user, ledger)).resolves.toMatchObject({ receipts: [] });
  });
});
