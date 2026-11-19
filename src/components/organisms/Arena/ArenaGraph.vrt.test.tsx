// Browser mock factories must keep their import order (see the feed VRT harness).
/* eslint-disable simple-import-sort/imports */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { renderForVRT, matchVrtFrameScreenshot } from '@/test-utils/vrt';
import { ArenaPostGraph, ArenaPeopleGraph, ArenaTagsGraph } from './ArenaGraph';
import { rankArenaIdeas } from '@/libs/arena/arena';
import { createRef, type ComponentType } from 'react';
import { SocialGraph } from '@/organisms/SocialGraph/SocialGraph';
import type { SocialGraphHandle } from '@/organisms/SocialGraph/SocialGraph.types';
import type { GraphPosition } from '@/libs/graph/graph.types';
import type { UsePostDetailsResult } from '@/hooks/usePostDetails/usePostDetails.types';
import { parseCompositeId } from '@/models/models.utils';
import { buildUri } from 'pubky-social-specs';

// Canonical owners from pubky-social-specs/testing and canonical post IDs: a reply
// must pass the same URI validation in this browser fixture as in production.
const graphIds = vi.hoisted(() => {
  const alice = '5kjj6uydjfsg1ojd83urbsos7omkosi5pmpa13hqec4ye5okhody';
  const bob = 'ajqyiyd8gkzct4ncoqzg48tye7k5mtba7aogkh8wpuct7tjk7gny';
  const carol = '3emxro3id6h55wz7agg9j64x4wx9oxschoo1o63uhjxskac6od3y';
  return {
    alice,
    bob,
    carol,
    one: `${alice}:0035QZPT4QG00`,
    two: `${bob}:0035QZPT4QG02`,
    three: `${alice}:0035QZPT4QG04`,
    names: { [alice]: 'alice', [bob]: 'bob', [carol]: 'carol' } as Record<string, string>,
    // fakeOwner(4) through fakeOwner(13), kept as values for browser mock hoisting.
    writers: [
      '6xek5rdncwb9uk1eih4w3qjzgt5ekqd5sbxr3shw4dd4ii9eofyy',
      '9qpfkw3ojyke3r837wmpkznawa6ctowxzjxodwnum3y7nh4h7y5y',
      'hpkcb84wgxmn4qcskdxxtgdqbi97kzyc841q5t3jqgsczsdhhs4y',
      '7cxdozygd5yioy38nm6sn9ebuh43tjzag114bu8q9himy9getuby',
      '1dfhdxgg6w76hc3p5wmsfcg4jcyds7jkwhjz4nnmmy69qmtoewxy',
      'unyu19hw5ysjsnchuh4xsipi5ff8pd66iwjdyyhc447a3nwrftwy',
      'ob843c9owxzdie8urm6pprcdqerssrk7f8w7af8s9fmjceprr8iy',
      'tyniehfnt5hw9g1ncdxw678chbb1p47jrxwjn83tq9eq5beojnqy',
      's8boze9i6tbozazzb3u9qpwwyrifz5e6q6m9mxhseirnrc5gjrzy',
      'zgr9gaf85fk87sngjtng7w951pobcf9kxsmmtpnt3x8fuf61rbcy',
    ],
  };
});

const realNow = Date.now;
const profileFixture = vi.hoisted(() => ({ followers: 90 }));
vi.mock('@/hooks/useArenaFriendships/useArenaFriendships', () => ({
  useArenaFriendships: () => ({ pairs: [], error: false, retry: vi.fn() }),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/arena',
  useSearchParams: () => new URLSearchParams(),
}));
const realMatchMedia = window.matchMedia.bind(window);
beforeEach(() => {
  profileFixture.followers = 90;
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => {
    const media = realMatchMedia(query);
    if (query === '(prefers-reduced-motion: reduce)') Object.defineProperty(media, 'matches', { value: true });
    return media;
  });
});
afterEach(() => {
  Date.now = realNow;
  vi.restoreAllMocks();
});

// Pin fixture coordinates so engine/import timing cannot change the pixel baseline.
// Unpinned placement is checked separately below; canvas and popup rendering
// use the actual Graph Explorer renderer in every case.
function fixturePositions(entries: [string, number, number][]) {
  return new Map<string, GraphPosition>(entries.map(([id, x, y]) => [id, { x, y, fx: x, fy: y }]));
}

// Vite does not apply Next's App Router dynamic-import transform. Preserve the
// forwarded canvas ref with React.lazy, as the App Router does in production.
vi.mock('next/dynamic', async () => {
  const { lazy, Suspense } = await import('react');
  return {
    __esModule: true,
    default: (load: () => Promise<{ default: ComponentType<Record<string, unknown>> }>) => {
      const Component = lazy(load);
      return function Dynamic(props: Record<string, unknown>) {
        return (
          <Suspense fallback={null}>
            <Component {...props} />
          </Suspense>
        );
      };
    },
  };
});

vi.mock('@/hooks/useArenaGraphMetadata/useArenaGraphMetadata', () => ({
  useArenaGraphMetadata: () => ({
    loading: false,
    error: false,
    retry: vi.fn(),
    metadata: {
      authors: new Map([
        [graphIds.alice, { name: 'Alice', image: null }],
        [graphIds.bob, { name: 'Bob', image: null }],
      ]),
      postTags: new Map([
        [graphIds.one, ['pubky', 'design']],
        [graphIds.two, ['pubky', 'design']],
        [graphIds.three, ['pubky']],
        ...Array.from({ length: 10 }, (_, index): [string, string[]] => [
          `${graphIds.writers[index]}:0035QZPT4QG00`,
          index < 3 ? ['pubky', `topic${index}`] : [`topic${index}`, 'extra' + index],
        ]),
      ]),
      reposts: new Map(),
      profileTags: new Map([
        [graphIds.alice, ['design']],
        [graphIds.bob, ['design']],
      ]),
    },
  }),
}));
vi.mock('@/hooks/useBulkUserAvatars/useBulkUserAvatars', () => ({
  useBulkUserAvatars: () => ({
    usersMap: new Map([
      [graphIds.alice, { id: graphIds.alice, name: 'Alice' }],
      [graphIds.bob, { id: graphIds.bob, name: 'Bob' }],
    ]),
  }),
}));
const preview = vi.hoisted(() => ({ enabled: false }));
vi.mock('./useArenaPostImages', () => ({
  useArenaPostImages: () =>
    preview.enabled ? new Map([[graphIds.three, { src: '/images/landing-webbroken1.webp' }]]) : new Map(),
}));
vi.mock('@/hooks/usePostDetails/usePostDetails', () => ({
  usePostDetails: (postId: string | null | undefined): UsePostDetailsResult => {
    if (!postId) return { postDetails: null, isLoading: false };
    const { pubky, id } = parseCompositeId(postId);
    return {
      postDetails: {
        id: postId,
        uri: buildUri(pubky, 'post', id),
        content: 'A shared view of ideas',
        kind: 'short',
        indexed_at: 1000,
        attachments: null,
        is_moderated: false,
        is_blurred: false,
      },
      isLoading: false,
    };
  },
}));
vi.mock('@/hooks/useStreamPagination/useStreamPagination', () => ({
  useStreamPagination: () => ({
    postIds: [],
    loading: false,
    loadingMore: false,
    hasMore: false,
    error: null,
    loadMore: vi.fn(),
    refresh: vi.fn(),
  }),
}));
vi.mock('@/hooks/useArenaIdeas/useArenaIdeas', () => ({
  useArenaIdeas: () => ({ ideas, loading: false, error: null }),
}));
vi.mock('@/hooks/useUserInfoPopoverData/useUserInfoPopoverData', () => ({
  useUserInfoPopoverData: () => ({
    isCurrentUser: false,
    isLoading: false,
    profileBio: 'Building shared views of people, posts and ideas.',
    followers: [],
    following: [],
    followersCount: profileFixture.followers,
    followingCount: 12,
    statsFollowers: profileFixture.followers,
    statsFollowing: 12,
    isFollowing: false,
    isFollowingStatusLoading: false,
  }),
}));
vi.mock('@/hooks/useUserInfoPopoverActions/useUserInfoPopoverActions', () => ({
  useUserInfoPopoverActions: () => ({ isLoading: false, onEditClick: vi.fn(), onFollowClick: vi.fn() }),
}));

const ideas = rankArenaIdeas(
  [
    {
      id: graphIds.one,
      author: graphIds.alice,
      preview: 'A shared view of ideas',
      kind: 'short',
      indexedAt: 1000,
      tags: 12,
      replies: 4,
      reposts: 2,
      replyTo: null,
    },
    {
      id: graphIds.two,
      author: graphIds.bob,
      preview: 'Connections in context',
      kind: 'long',
      indexedAt: 2000,
      tags: 8,
      replies: 2,
      reposts: 1,
      replyTo: graphIds.one,
    },
    {
      id: graphIds.three,
      author: graphIds.alice,
      preview: 'A different perspective',
      kind: 'image',
      indexedAt: 3000,
      tags: 3,
      replies: 0,
      reposts: 0,
      replyTo: null,
    },
  ],
  'popular',
);

describe('Arena graph', () => {
  it.each([1200, 390])('draws dashed friendships that brighten on avatar hover at %i px', async (width) => {
    const ref = createRef<SocialGraphHandle>();
    await renderForVRT(
      <div className="h-135 p-6">
        <SocialGraph
          ref={ref}
          nodeDepth
          positions={fixturePositions([
            [`user:${graphIds.alice}`, -160, 0],
            [`user:${graphIds.bob}`, 160, 0],
            [`user:${graphIds.carol}`, 0, -180],
            ['tag:design', 0, 180],
          ])}
          nodes={[
            ...[graphIds.alice, graphIds.bob, graphIds.carol].map((id) => ({
              kind: 'user' as const,
              id: `user:${id}`,
              pubky: id,
              name: `${graphIds.names[id] ?? id} Example`,
              image: null,
            })),
            { kind: 'tag', id: 'tag:design', label: 'design', count: 2 },
          ]}
          edges={[
            { source: `user:${graphIds.alice}`, target: `user:${graphIds.bob}`, type: 'FRIEND' },
            { source: 'tag:design', target: `user:${graphIds.alice}`, type: 'TAGGED' },
            { source: 'tag:design', target: `user:${graphIds.carol}`, type: 'TAGGED' },
          ]}
          annotations={
            new Map(
              [graphIds.alice, graphIds.bob, graphIds.carol].map((id, index) => [
                `user:${id}`,
                {
                  rank: index + 1,
                  title: `${graphIds.names[id] ?? id} Example`,
                  metric: `${90 - index * 20} followers`,
                },
              ]),
            )
          }
          focusId={null}
          selectedId={null}
          relationships={new Map()}
          opacityTiers={
            new Map(
              [`user:${graphIds.alice}`, `user:${graphIds.bob}`, `user:${graphIds.carol}`, 'tag:design'].map((id) => [
                id,
                'center',
              ]),
            )
          }
          sizeTiers={
            new Map(
              [`user:${graphIds.alice}`, `user:${graphIds.bob}`, `user:${graphIds.carol}`].map((id) => [id, 'center']),
            )
          }
          spotlight={null}
          pathIds={null}
          communities={null}
          communityLabels={new Map()}
          onNodeClick={vi.fn()}
          onNodeExpand={vi.fn()}
          onBackgroundClick={vi.fn()}
        />
      </div>,
      { viewport: { width, height: 650 } },
    );
    Date.now = realNow;
    await expect.poll(() => ref.current?.isSettled(), { timeout: 10_000 }).toBe(true);
    const canvas = document.querySelector('canvas')!;
    // The engine settles before its first camera fit and paint have finished.
    let lastFrame = '';
    let stableFrames = 0;
    await expect
      .poll(
        () => {
          const frame = canvas.toDataURL();
          stableFrames = frame === lastFrame ? stableFrames + 1 : 0;
          lastFrame = frame;
          return stableFrames >= 4;
        },
        { timeout: 5_000, interval: 100 },
      )
      .toBe(true);
    const linePixels = () => {
      const point = ref.current!.screenMidpointOf(`user:${graphIds.alice}`, `user:${graphIds.bob}`)!;
      const rect = canvas.getBoundingClientRect();
      const x = Math.round((point.x * canvas.width) / rect.width);
      const y = Math.round((point.y * canvas.height) / rect.height);
      const pixels = canvas.getContext('2d')!.getImageData(x - 30, y - 1, 60, 3).data;
      return Array.from({ length: 60 }, (_, col) =>
        Math.max(...[0, 1, 2].map((row) => pixels[(row * 60 + col) * 4 + 3])),
      );
    };
    await expect.poll(() => linePixels().some((alpha) => alpha > 0)).toBe(true);
    const resting = linePixels();
    expect(resting.some((alpha) => alpha === 0)).toBe(true);
    const restingSum = resting.reduce((sum, alpha) => sum + alpha, 0);
    const browser = /Firefox/.test(navigator.userAgent)
      ? 'firefox'
      : /Chrome/.test(navigator.userAgent)
        ? 'chromium'
        : 'webkit';
    await page.screenshot({ path: `../../../../.vitest-attachments/arena-friendships-${width}-${browser}.png` });
    await userEvent.hover(page.elementLocator(canvas), {
      position: ref.current!.screenPositionOf(`user:${graphIds.alice}`)!,
    });
    await expect.poll(() => ref.current?.hoveredId()).toBe(`user:${graphIds.alice}`);
    await expect.poll(() => linePixels().reduce((sum, alpha) => sum + alpha, 0)).toBeGreaterThan(restingSum * 1.5);
    await page.screenshot({ path: `../../../../.vitest-attachments/arena-friendships-hover-${width}-${browser}.png` });
    await userEvent.hover(page.elementLocator(canvas), { position: { x: 5, y: 5 } });
    await expect.poll(() => ref.current?.hoveredId()).toBe(null);
    await expect.poll(() => linePixels().reduce((sum, alpha) => sum + alpha, 0)).toBeLessThanOrEqual(restingSum + 5);
  });

  it.each([
    { topic: null, width: 1200, limit: 10, reducedMotion: true },
    { topic: null, width: 1200, limit: 10, reducedMotion: false },
    { topic: 'pubky', width: 1200, limit: 10, reducedMotion: true },
    { topic: null, width: 390, limit: 3, reducedMotion: true },
  ])(
    'fits an unpinned content graph ($topic, $width px, reduced motion: $reducedMotion)',
    async ({ topic, width, limit, reducedMotion }) => {
      vi.mocked(window.matchMedia).mockImplementation((query) => {
        const media = realMatchMedia(query);
        if (query === '(prefers-reduced-motion: reduce)')
          Object.defineProperty(media, 'matches', { value: reducedMotion });
        return media;
      });
      const positions = new Map<string, GraphPosition>();
      const titles = [
        'A shared view of ideas',
        'Connections in context',
        'Building in the open',
        'Designing for people',
        'A different perspective',
        'Small steps forward',
        'Learning from the community',
        'An independent voice',
        'Making things together',
        'Looking ahead',
      ];
      const contenders = rankArenaIdeas(
        titles.map((preview, index) => ({
          id: `${graphIds.writers[index]}:0035QZPT4QG00`,
          author: graphIds.writers[index],
          preview,
          kind: 'short',
          indexedAt: 1000,
          tags: 20 - index,
          replies: 2,
          reposts: 1,
          replyTo: null,
        })),
        'popular',
      );
      await renderForVRT(
        <div className="p-6">
          <ArenaPostGraph
            ideas={contenders}
            positions={positions}
            metric="popular"
            topic={topic}
            renderLimit={limit}
            onSelect={vi.fn()}
            onTopic={vi.fn()}
          />
        </div>,
        { viewport: { width, height: 850 } },
      );
      Date.now = realNow;
      await expect.element(page.getByRole('region', { name: 'Arena graph' })).toHaveAttribute('aria-busy', 'false');
      expect([...positions.keys()].filter((id) => id.startsWith('post:'))).toHaveLength(limit);
      expect([...positions.keys()].filter((id) => id.startsWith('tag:'))).toHaveLength(topic || limit === 3 ? 1 : 8);
      const canvas = document.querySelector('canvas')!;
      const context = canvas.getContext('2d')!;
      let lastFrame = '';
      let stableFrames = 0;
      await expect
        .poll(
          () => {
            const frame = canvas.toDataURL();
            stableFrames = frame === lastFrame ? stableFrames + 1 : 0;
            lastFrame = frame;
            return stableFrames >= 4;
          },
          { interval: 100 },
        )
        .toBe(true);
      // The camera must include painted labels, not just the node centers.
      for (const [x, y, w, h] of [
        [0, 0, 4, canvas.height],
        [canvas.width - 4, 0, 4, canvas.height],
        [0, 0, canvas.width, 4],
        [0, canvas.height - 4, canvas.width, 4],
      ]) {
        const pixels = context.getImageData(x, y, w, h).data;
        expect(
          Array.from(pixels)
            .filter((_, index) => index % 4 === 3)
            .some((alpha) => alpha > 0),
        ).toBe(false);
      }
      await page.getByRole('button', { name: `Top ${limit}` }).click();
      await page.getByRole('button', { name: 'Rank 1, A shared view of ideas, 31 points' }).click();
      await expect
        .element(page.getByRole('dialog', { name: width < 640 ? 'Original Post' : 'Rank 1 details' }))
        .toBeVisible();
    },
  );

  it.each(['popular', 'gems'] as const)(
    'renders %s ranked tags and opens matching posts without changing filters',
    async (metric) => {
      const onTopic = vi.fn();
      const topics = ['pubky', 'self-custody', 'ai'].map((label, index) => ({
        label,
        tagged_count: metric === 'gems' ? 2 : 14 - index,
        ...(metric === 'gems' ? { score: 18 - index * 4 } : {}),
        taggers_count: 1,
        taggers_id: [graphIds.alice],
      }));
      await renderForVRT(
        <div className="p-6">
          <ArenaTagsGraph
            topics={topics}
            metric={metric}
            positions={fixturePositions([
              ['tag:pubky', -210, -120],
              ['tag:self-custody', 190, -120],
              ['tag:ai', 0, 140],
              [`user:${graphIds.alice}`, 0, 0],
            ])}
            topic={null}
            onSelect={vi.fn()}
            onTopic={onTopic}
          />
        </div>,
        { viewport: { width: 1200, height: 850 } },
      );
      Date.now = realNow;
      await expect.poll(() => document.querySelector('canvas')?.width ?? 0).toBeGreaterThan(0);
      await expect.element(page.getByRole('region', { name: 'Arena graph' })).toHaveAttribute('aria-busy', 'false');
      // Painted labels must stay inside the canvas after the camera fits.
      // The old point-only fit clipped the long self-custody chip at the right edge.
      const canvas = document.querySelector('canvas')!;
      const context = canvas.getContext('2d')!;
      for (const x of [0, canvas.width - 4]) {
        const pixels = context.getImageData(x, 0, 4, canvas.height).data;
        expect(
          Array.from(pixels)
            .filter((_, index) => index % 4 === 3)
            .some((alpha) => alpha > 0),
        ).toBe(false);
      }
      await matchVrtFrameScreenshot(metric === 'gems' ? 'arena-graph-undiscovered-tags' : 'arena-graph-tags');
      await page.getByRole('button', { name: 'Top 10' }).click();
      await page.getByRole('button', { name: `self-custody tag (${metric === 'gems' ? 2 : 13} posts)` }).click();
      expect(onTopic).not.toHaveBeenCalled();
      await expect.element(page.getByRole('dialog', { name: 'Rank 2 details' })).toBeVisible();
      await expect.element(page.getByRole('list', { name: 'Matching posts' })).toBeVisible();
    },
  );

  it.each([
    { reducedMotion: false, nodeDepth: false },
    { reducedMotion: true, nodeDepth: false },
    { reducedMotion: false, nodeDepth: true },
    { reducedMotion: true, nodeDepth: true },
  ])(
    'keeps a dragged tag pinned and clickable (reduced motion: $reducedMotion, depth: $nodeDepth)',
    async ({ reducedMotion, nodeDepth }) => {
      vi.mocked(window.matchMedia).mockImplementation((query) => {
        const media = realMatchMedia(query);
        if (query === '(prefers-reduced-motion: reduce)') {
          Object.defineProperty(media, 'matches', { value: reducedMotion });
        }
        return media;
      });
      const ref = createRef<SocialGraphHandle>();
      const clicked = vi.fn();
      const positions = fixturePositions([
        ['tag:pubky', -180, 0],
        [`user:${graphIds.alice}`, 180, 0],
        ['tag:other', 0, -160],
      ]);
      await renderForVRT(
        <div className="h-[650px] p-6">
          <SocialGraph
            ref={ref}
            nodeDepth={nodeDepth}
            annotations={
              new Map([[`user:${graphIds.alice}`, { rank: 6, title: 'Alice Example', metric: '100 followers' }]])
            }
            positions={positions}
            nodes={[
              { kind: 'tag', id: 'tag:pubky', label: 'pubky', count: 12 },
              { kind: 'user', id: `user:${graphIds.alice}`, pubky: graphIds.alice, name: 'Alice', image: null },
              { kind: 'tag', id: 'tag:other', label: 'Other topic', count: 3 },
            ]}
            edges={[{ source: 'tag:pubky', target: `user:${graphIds.alice}`, type: 'TAGGED', label: 'pubky' }]}
            focusId={null}
            selectedId={null}
            relationships={new Map()}
            opacityTiers={new Map()}
            sizeTiers={new Map()}
            spotlight={null}
            pathIds={null}
            communities={null}
            communityLabels={new Map()}
            onNodeClick={clicked}
            onNodeExpand={vi.fn()}
            onBackgroundClick={vi.fn()}
          />
        </div>,
        { viewport: { width: 1200, height: 850 } },
      );
      Date.now = realNow;
      await expect.poll(() => ref.current?.isSettled(), { timeout: 10_000 }).toBe(true);
      let previousPoint: { x: number; y: number } | null = null;
      let stableFrames = 0;
      await expect
        .poll(
          () => {
            const point = ref.current?.screenPositionOf('tag:pubky');
            if (!point) return false;
            stableFrames =
              previousPoint && Math.hypot(point.x - previousPoint.x, point.y - previousPoint.y) < 0.1
                ? stableFrames + 1
                : 0;
            previousPoint = point;
            return stableFrames >= 4;
          },
          { timeout: 5_000, interval: 100 },
        )
        .toBe(true);
      const canvas = page.elementLocator(document.querySelector('canvas')!);
      const sampleAlpha = (id: string) => {
        const element = document.querySelector('canvas')!;
        const point = ref.current!.screenPositionOf(id)!;
        const rect = element.getBoundingClientRect();
        return element
          .getContext('2d')!
          .getImageData(
            Math.round((point.x * element.width) / rect.width),
            Math.round((point.y * element.height) / rect.height),
            1,
            1,
          ).data[3];
      };
      const originalAlpha = sampleAlpha('tag:other');
      const restingFrame = document.querySelector('canvas')!.toDataURL();
      await expect
        .poll(async () => {
          const point = ref.current?.screenPositionOf('tag:pubky');
          if (!point) return null;
          await userEvent.hover(canvas, { position: point });
          return ref.current?.hoveredId();
        })
        .toBe('tag:pubky');
      if (nodeDepth) {
        await expect.poll(() => sampleAlpha('tag:other')).toBeLessThan(originalAlpha * 0.75);
        await expect.poll(() => sampleAlpha(`user:${graphIds.alice}`)).toBeGreaterThan(240);
        await userEvent.hover(canvas, { position: { x: 10, y: 10 } });
        await expect.poll(() => sampleAlpha('tag:other')).toBeGreaterThanOrEqual(originalAlpha - 2);
        // Hover growth and dimming must leave no old text, chip or avatar pixels.
        await expect.poll(() => document.querySelector('canvas')!.toDataURL() === restingFrame).toBe(true);
        await userEvent.hover(canvas, { position: ref.current!.screenPositionOf(`user:${graphIds.alice}`)! });
        await expect.poll(() => ref.current?.hoveredId()).toBe(`user:${graphIds.alice}`);
        await expect.poll(() => sampleAlpha('tag:other')).toBeLessThan(originalAlpha * 0.75);
        await userEvent.hover(canvas, { position: { x: 10, y: 10 } });
        await expect.poll(() => document.querySelector('canvas')!.toDataURL() === restingFrame).toBe(true);
      }
      const point = ref.current?.screenPositionOf('tag:pubky');
      if (!point) throw new Error('The graph tag did not render');
      const target = { x: point.x + 70, y: point.y + 70 };
      await userEvent.dragAndDrop(canvas, canvas, { sourcePosition: point, targetPosition: target });
      await expect.poll(() => ref.current?.pinnedIds()).toContain('tag:pubky');
      expect(positions.get('tag:pubky')?.__pinned).toBe(true);
      const moved = ref.current?.screenPositionOf('tag:pubky');
      if (!moved) throw new Error('The dragged tag disappeared');
      expect(Math.hypot(moved.x - point.x, moved.y - point.y)).toBeGreaterThan(50);
      await expect
        .poll(
          async () => {
            const current = ref.current?.screenPositionOf('tag:pubky');
            if (!current) return null;
            await userEvent.hover(canvas, { position: current });
            return ref.current?.hoveredId();
          },
          { timeout: 5_000 },
        )
        .toBe('tag:pubky');
      await userEvent.click(canvas, { position: ref.current!.screenPositionOf('tag:pubky')! });
      await expect.poll(() => clicked.mock.calls, { timeout: 5_000 }).toContainEqual(['tag:pubky']);
    },
  );

  it('renders the reused canvas with ranks and an anchored popup', async () => {
    await renderForVRT(
      <div className="p-6">
        <ArenaPostGraph
          ideas={ideas}
          positions={fixturePositions([
            [`post:${graphIds.one}`, -230, 0],
            [`post:${graphIds.two}`, 230, 40],
            [`post:${graphIds.three}`, -60, 170],
            [`user:${graphIds.alice}`, -200, -160],
            [`user:${graphIds.bob}`, 230, -170],
            ['tag:pubky', 0, -90],
            ['tag:design', 30, 50],
          ])}
          metric="popular"
          topic="pubky"
          selectedId={graphIds.one}
          onSelect={vi.fn()}
          onTopic={vi.fn()}
        />
      </div>,
      { viewport: { width: 1200, height: 850 } },
    );
    // Kapsule's debounced graph updates require an advancing clock. These fixtures
    // have no relative-time UI, so the standard VRT frozen clock is unnecessary.
    Date.now = realNow;
    await expect.poll(() => document.querySelector('canvas')?.width ?? 0).toBeGreaterThan(0);
    await expect.element(page.getByRole('region', { name: 'Arena graph' })).toHaveAttribute('aria-busy', 'false');
    await page.getByRole('button', { name: 'Top 10' }).click();
    await page.getByRole('button', { name: 'Rank 1, A shared view of ideas, 34 points' }).click();
    await expect.element(page.getByRole('dialog', { name: 'Rank 1 details' })).toBeVisible();
    await matchVrtFrameScreenshot('arena-graph-post-popup');
  });

  it.each([
    { metric: 'popular' as const, width: 1200 },
    { metric: 'gems' as const, width: 1200 },
    { metric: 'gems' as const, width: 390 },
  ])('renders $metric people with contextual tags and counts at $width', async ({ metric, width }) => {
    profileFixture.followers = metric === 'gems' ? 9 : 90;
    const users = [graphIds.alice, graphIds.bob, graphIds.carol].map((id, index) => ({
      id,
      name: graphIds.names[id] ?? id,
      bio: '',
      image: null,
      avatarUrl: null,
      status: null,
      counts: { posts: 12, tags: 5, followers: metric === 'gems' ? 9 - index : 90 - index * 20, following: 2 },
      discovery: { posts: 3, score: 90 - index * 20 },
    }));
    await renderForVRT(
      <div className="p-6">
        <ArenaPeopleGraph
          users={users}
          positions={fixturePositions([
            [`user:${graphIds.alice}`, 230, 20],
            [`user:${graphIds.bob}`, -230, 20],
            [`user:${graphIds.carol}`, -40, -170],
            ['tag:design', 0, 20],
          ])}
          metric={metric}
          topic={null}
          selectedId={graphIds.alice}
          onSelect={vi.fn()}
          onTopic={vi.fn()}
        />
      </div>,
      { viewport: { width, height: 850 } },
    );
    Date.now = realNow;
    await expect.poll(() => document.querySelector('canvas')?.width ?? 0).toBeGreaterThan(0);
    await expect.element(page.getByRole('region', { name: 'Arena graph' })).toHaveAttribute('aria-busy', 'false');
    await page.getByRole('button', { name: 'Top 10' }).click();
    await page
      .getByRole('button', {
        name: `Rank 1, alice, ${metric === 'gems' ? '5 tags, 12 posts, 9 followers' : '90 followers'}`,
      })
      .click();
    await expect.element(page.getByRole('dialog', { name: 'Rank 1 details' })).toBeVisible();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    await matchVrtFrameScreenshot(
      metric === 'gems' ? `arena-graph-undiscovered-people-${width}` : 'arena-graph-people',
    );
  });
});

it('shows image entries as 16:9 thumbnails in Top 10 and opens their details', async () => {
  preview.enabled = true;
  try {
    await renderForVRT(
      <div className="p-6">
        <ArenaPostGraph
          ideas={ideas}
          positions={fixturePositions([
            [`post:${graphIds.one}`, -230, 0],
            [`post:${graphIds.two}`, 230, 40],
            [`post:${graphIds.three}`, -60, 170],
            [`user:${graphIds.alice}`, -200, -160],
            [`user:${graphIds.bob}`, 230, -170],
            ['tag:pubky', 0, -90],
            ['tag:design', 30, 50],
          ])}
          metric="popular"
          topic={null}
          onSelect={vi.fn()}
          onTopic={vi.fn()}
        />
      </div>,
      { viewport: { width: 1200, height: 850 } },
    );
    Date.now = realNow;
    await expect.element(page.getByRole('region', { name: 'Arena graph' })).toHaveAttribute('aria-busy', 'false');
    await page.getByRole('button', { name: 'Top 10' }).click();
    const item = page.getByRole('button', { name: /Rank 3, A different perspective/ });
    await expect.element(item).toBeVisible();
    const image = item.element().querySelector('img')!;
    await expect.poll(() => image.complete && image.naturalWidth > 0).toBe(true);
    const bounds = image.getBoundingClientRect();
    expect(bounds.width / bounds.height).toBeCloseTo(16 / 9, 1);
    expect(item.element().textContent).not.toContain('A different perspective');
    await item.click();
    await expect.element(page.getByRole('dialog', { name: 'Rank 3 details' })).toBeVisible();
    await page.getByRole('button', { name: 'Close details' }).click();
    await page.getByRole('button', { name: 'Top 10' }).click();
    await expect.element(item).toBeVisible();
    await matchVrtFrameScreenshot('arena-graph-image-ranking');
  } finally {
    preview.enabled = false;
  }
});
