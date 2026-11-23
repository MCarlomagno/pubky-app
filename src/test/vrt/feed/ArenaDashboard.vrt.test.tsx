// Keep mock factory import order stable in the browser harness.
/* eslint-disable simple-import-sort/imports */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ComponentType, ReactNode } from 'react';
import { page, server } from 'vitest/browser';
import { renderForVRT, matchVrtFrameScreenshot, matchVrtElementScreenshot } from '@/test-utils/vrt';
import { Hot } from '@/templates/Feed/Hot/Hot';
import { ArenaDashboard } from '@/organisms/Arena/ArenaDashboard';
import { ArenaDashboardVisuals } from '@/organisms/Arena/ArenaDashboardVisuals';
import { ArenaSummaryCards } from '@/organisms/Arena/ArenaSummaryCards';
import { CONTENT_GUTTER_CLASS } from '@/config/layoutClasses';
import { TIMEFRAME } from '@/stores/hot/hot.types';

const realNow = Date.now;
afterEach(() => {
  Date.now = realNow;
});

// Settle JavaScript-driven counters as well as the harness's CSS animations.
vi.mock('motion/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('motion/react')>()),
  useReducedMotion: () => true,
}));

// Preserve the App Router's forwarded canvas ref in Vite's browser runtime.
vi.mock('next/dynamic', async () => {
  const { lazy, Suspense } = await import('react');
  return {
    __esModule: true,
    default: (
      load: () => Promise<{ default: ComponentType<Record<string, unknown>> } | ComponentType<Record<string, unknown>>>,
    ) => {
      const Component = lazy(async () => {
        const loaded = await load();
        return 'default' in loaded ? loaded : { default: loaded };
      });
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
// Keep lazy cards mounted while capturing; viewport activation is covered by unit tests.
vi.mock('@/hooks/useViewportObserver/useViewportObserver', () => ({
  useViewportObserver: () => ({ ref: vi.fn(), isVisible: true }),
}));
vi.mock('@/hooks/useArenaGraphMetadata/useArenaGraphMetadata', () => ({
  useArenaGraphMetadata: () => ({
    metadata: { authors: new Map(), postTags: new Map(), reposts: new Map(), profileTags: new Map() },
    loading: false,
    error: false,
    retry: vi.fn(),
  }),
}));
vi.mock('@/hooks/useArenaFriendships/useArenaFriendships', () => ({
  useArenaFriendships: () => ({
    pairs: [
      ['author0', 'author1'],
      ['author2', 'author3'],
    ],
    error: false,
    retry: vi.fn(),
  }),
}));
vi.mock('@/hooks/useArenaPostResults/useArenaPostResults', async () => {
  const { rankArenaIdeas } = await import('@/libs/arena/arena');
  return {
    useArenaPostResults: () => ({
      ranked: rankArenaIdeas(fixture.empty ? [] : fixture.ideas, 'replies'),
      preparingCandidates: fixture.loading,
      error: null,
      streamError: null,
      refresh: vi.fn(),
    }),
  };
});

const navigation = vi.hoisted(() => ({ search: '', push: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/arena',
  useRouter: () => ({ push: navigation.push }),
  useSearchParams: () => new URLSearchParams(navigation.search),
}));
vi.mock('@/organisms/Arena/Arena', () => ({ Arena: () => null }));
vi.mock('@/organisms/Awards/AwardsPage', () => ({ AwardsPage: () => null }));
vi.mock('@/organisms/ContentLayout/ContentLayout', () => ({
  ContentLayout: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock('@/hooks/useFollowUser/useFollowUser', () => ({
  useFollowUser: () => ({ toggleFollow: vi.fn(), isUserLoading: () => false }),
}));
vi.mock('@/hooks/useTtlSubscription/useTtlSubscription', () => ({
  useTtlSubscription: () => ({ ref: () => {} }),
}));
vi.mock('@/hooks/useUserProfile/useUserProfile', () => ({
  useUserProfile: (id: string) => ({
    profile: { name: fixture.users.find((user) => user.id === id)?.name ?? id, avatarUrl: undefined },
    isLoading: false,
  }),
}));

const fixture = vi.hoisted(() => {
  const generatedAt = Date.UTC(2026, 10, 11, 12);
  const ideas = Array.from({ length: 3 }, (_, i) => ({
    id: `author${i}:post`,
    author: `author${i}`,
    kind: i === 2 ? 'long' : 'short',
    preview: [
      'A new way to share ideas with the community.',
      'What are you building this week?',
      'A guide to your first Pubky app',
    ][i],
    indexedAt: generatedAt - (i + 1) * 24 * 60 * 60 * 1000,
    tags: 9 - i,
    taggings: 15 - i,
    replies: 5 - i,
    reposts: 2 - i,
    isRepost: i === 0,
    replyTo: null,
  }));
  const users = ['River', 'Robin', 'Sage', 'Rowan', 'Sky', 'Sol', 'Taylor', 'Avery'].map((name, i) => ({
    id: `author${i}`,
    name,
    bio: 'Sharing ideas and building things together.',
    avatarUrl: null,
    image: null,
    status: null,
    counts: { followers: 120 - i * 20, posts: 20, tags: 10, following: 15 },
  }));
  return { ideas, users, generatedAt, loading: false, empty: false, error: false, fullHistory: false };
});
vi.mock('@/hooks/useArenaSnapshot/useArenaSnapshot', () => ({
  useArenaSnapshot: () => ({
    data:
      fixture.loading || fixture.error
        ? undefined
        : {
            generatedAt: fixture.generatedAt,
            ideas: fixture.empty
              ? []
              : fixture.fullHistory
                ? fixture.ideas.map((idea, index) => ({
                    ...idea,
                    indexedAt: fixture.generatedAt - (index + 1) * 365 * 86400000,
                  }))
                : fixture.ideas,
          },
    loading: fixture.loading,
    error: fixture.error,
    retry: vi.fn(),
  }),
}));
vi.mock('@/hooks/useArenaPeople/useArenaPeople', () => ({
  useArenaPeople: () => ({
    users: fixture.loading || fixture.empty ? [] : fixture.users,
    loading: fixture.loading,
    error: null,
    retry: vi.fn(),
  }),
}));
vi.mock('@/hooks/useHotTags/useHotTags', () => ({
  useHotTags: () => ({
    rawTags: [
      'pubky',
      'bitcoin',
      'design',
      'music',
      'art',
      'technology',
      'photography',
      'nature',
      'books',
      'community',
    ].map((label, i) => ({ label, tagged_count: 50 - i * 4 })),
    isLoading: fixture.loading,
    error: null,
    refetch: vi.fn(),
  }),
}));
vi.mock('@/hooks/useMutedUsers/useMutedUsers', () => ({ useMutedUsers: () => ({ isMuted: () => false }) }));
vi.mock('@/hooks/useBulkUserAvatars/useBulkUserAvatars', () => ({
  useBulkUserAvatars: () => ({
    usersMap: new Map(fixture.users.map((user) => [user.id, { ...user, avatarUrl: undefined }])),
  }),
}));
vi.mock('@/hooks/useRepostInfo/useRepostInfo', () => ({
  useRepostInfo: () => ({ isRepost: false, originalPostId: null }),
}));
vi.mock('@/hooks/usePostDetails/usePostDetails', () => ({
  usePostDetails: (postId: string) => ({
    postDetails: {
      ...fixture.ideas.find((idea) => idea.id === postId),
      content: fixture.ideas.find((idea) => idea.id === postId)?.preview ?? '',
      attachments: [],
      is_blurred: false,
    },
    isLoading: fixture.loading,
  }),
}));
vi.mock('@/hooks/useArenaIdeas/useArenaIdeas', () => ({
  useArenaIdeas: (ids: string[]) => ({ ideas: fixture.ideas.filter((idea) => ids.includes(idea.id)), loading: false }),
}));
vi.mock('@/organisms/Arena/useArenaPostImages', () => ({ useArenaPostImages: () => new Map() }));
vi.mock('@/organisms/Arena/ArenaPostDialog', () => ({ ArenaPostDialog: () => null }));

beforeEach(() => {
  fixture.loading = false;
  fixture.empty = false;
  fixture.error = false;
  fixture.fullHistory = false;
  navigation.search = '';
  navigation.push.mockReset();
});

describe('Tagged all-time Leaderboard', () => {
  it.each([1440, 390])('renders bounded all-time charts at %s px', async (width) => {
    fixture.fullHistory = true;
    await renderForVRT(
      <ArenaSummaryCards isMuted={() => false} timeframe={TIMEFRAME.ALL_TIME} reach="all" topic="bitcoin" />,
      {
        viewport: { width, height: 900 },
      },
    );
    const bars = page.getByRole('group', { name: 'Posts by period' }).element().querySelectorAll('[role="img"]');
    expect(bars.length).toBeLessThanOrEqual(32);
    expect(bars[0].getAttribute('aria-label')).toMatch(/2023.*–.*2023/);
    await expect
      .element(page.getByRole('region', { name: 'Posts', exact: true }).getByText('3', { exact: true }).last())
      .toBeVisible();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    await page.screenshot({ path: `../../../../.vitest-attachments/arena-all-time-${width}-${server.browser}.png` });
  });

  it.each([1440, 390])('recovers failed all-time scans at %s px without clearing tag or reach', async (width) => {
    fixture.error = true;
    navigation.search = 'tab=dashboard&timeframe=all_time&tag=bitcoin&reach=friends';
    await renderForVRT(<ArenaDashboard timeframe={TIMEFRAME.ALL_TIME} topic="bitcoin" reach="friends" />, {
      viewport: { width, height: 900 },
    });
    const region = page.getByRole('region', { name: 'Most popular post', exact: true });
    await expect.element(region.getByText('Try a shorter timeframe.')).toBeVisible();
    await region.getByRole('button', { name: 'Try This month', exact: true }).click();
    const [url, options] = navigation.push.mock.calls.at(-1)!;
    expect(Object.fromEntries(new URL(url, 'https://arena.example').searchParams)).toEqual({
      tab: 'dashboard',
      timeframe: 'this_month',
      tag: 'bitcoin',
      reach: 'friends',
    });
    expect(options).toEqual({ scroll: false });
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    await page.screenshot({
      path: `../../../../.vitest-attachments/arena-all-time-error-${width}-${server.browser}.png`,
    });
  });
});

describe('Arena dashboard empty rankings', () => {
  it.each([1440, 390])('offers filter recovery at %s px', async (width) => {
    fixture.empty = true;
    await renderForVRT(<ArenaDashboard reach="friends" timeframe={TIMEFRAME.TODAY} topic="design" />, {
      viewport: { width, height: 900 },
    });
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    const region = page.getByRole('region', { name: 'Most popular post', exact: true });
    region.element().scrollIntoView({ block: 'center' });
    for (const name of ['Try Everyone', 'Expand timeframe', 'Clear topic']) {
      await expect.element(region.getByRole('button', { name, exact: true })).toBeVisible();
    }
    await matchVrtElementScreenshot(region, `arena-dashboard-empty-${width}`);
  });
});

describe('Arena dashboard', () => {
  it.each([375, 390])('keeps mobile conversation cards separated at %s px', async (width) => {
    await renderForVRT(
      <div className={CONTENT_GUTTER_CLASS} data-mobile-conversation-preview>
        <ArenaDashboardVisuals timeframe={TIMEFRAME.THIS_MONTH} reach="all" emptyState={null} />
      </div>,
      { viewport: { width, height: 900 } },
    );
    const region = page.getByRole('region', { name: 'Conversation starters', exact: true });
    region.element().scrollIntoView({ block: 'center' });
    const cards = [...region.element().querySelectorAll('[data-position] > [data-slot="card"]')];
    expect(cards).toHaveLength(3);
    const left = cards[1].getBoundingClientRect();
    const right = cards[2].getBoundingClientRect();
    const overlap = Math.max(0, Math.min(left.right, right.right) - Math.max(left.left, right.left));
    expect(overlap / Math.min(left.width, right.width)).toBeLessThan(0.3);
    for (const card of cards) {
      const bounds = card.getBoundingClientRect();
      const visibleWidth = Math.min(bounds.right, width) - Math.max(bounds.left, 0);
      expect(visibleWidth / bounds.width).toBeGreaterThan(0.9);
    }
    for (const name of ['Robin', 'Sage']) {
      const bounds = region.getByText(name, { exact: true }).element().getBoundingClientRect();
      expect(bounds.left).toBeGreaterThanOrEqual(0);
      expect(bounds.right).toBeLessThanOrEqual(width);
    }
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    const preview = document.querySelector<HTMLElement>('[data-mobile-conversation-preview]')!;
    await matchVrtElementScreenshot(page.elementLocator(preview), `arena-conversations-spread-${width}`);
  });

  it.each([
    { width: 1440, height: 1000, columns: 3 },
    { width: 900, height: 1000, columns: 2 },
    { width: 375, height: 900, columns: 1 },
  ])('fits $columns columns at $width px', async ({ width, height, columns }) => {
    await renderForVRT(<Hot />, { viewport: { width, height } });
    Date.now = realNow;
    if (width < 640) await page.getByRole('button', { name: 'Open filters' }).click();
    await expect.element(page.getByRole('button', { name: 'Timeframe: This month' })).toBeVisible();
    await expect.element(page.getByRole('button', { name: 'Reach: Everyone' })).toBeVisible();
    if (width < 640) {
      const backdrop = document.querySelector<HTMLElement>('[data-cy="side-drawer-left-overlay"] > div')!;
      backdrop.click();
      await expect.poll(() => document.querySelector('[data-cy="side-drawer-left-overlay"]')).toBeNull();
    }
    const grid = document.querySelector<HTMLElement>('[data-arena-dashboard]')!;
    expect(getComputedStyle(grid).gridTemplateColumns.split(' ')).toHaveLength(columns);
    expect(grid.querySelectorAll('[data-slot="card"][role="region"]')).toHaveLength(11);
    const visuals = document.querySelector<HTMLElement>('[data-arena-dashboard-visuals]')!;
    expect(visuals.children).toHaveLength(1);
    const followed = grid.querySelector<HTMLElement>('[aria-label="Popular people"]')!;
    const arenaBounds = visuals.getBoundingClientRect();
    const followedBounds = followed.getBoundingClientRect();
    if (columns > 1) {
      expect(Math.abs(arenaBounds.top - followedBounds.top)).toBeLessThan(1);
      expect(Math.abs(arenaBounds.width - followedBounds.width * (columns === 3 ? 2 : 1))).toBeLessThan(2);
    } else {
      expect(followedBounds.top).toBeGreaterThanOrEqual(arenaBounds.bottom);
    }
    const summaries = document.querySelector<HTMLElement>('[data-arena-summaries]')!;
    expect(getComputedStyle(summaries).gridTemplateColumns.split(' ')).toHaveLength(columns);
    expect(summaries.querySelectorAll('[role="region"]')).toHaveLength(3);
    expect(summaries.querySelector('[role="region"]')!.getBoundingClientRect().height).toBeLessThan(250);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    await expect
      .element(page.getByRole('link', { name: 'Popular content: Most popular post' }))
      .toHaveAttribute('href', expect.stringContaining('tag='));
    await matchVrtFrameScreenshot(`arena-dashboard-${width}`);
  });
});

describe('Arena dashboard loading', () => {
  it.each([1440, 390])('matches loading content at %s px', async (width) => {
    fixture.loading = true;
    await renderForVRT(<ArenaDashboard />, { viewport: { width, height: 1000 } });
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    const grid = document.querySelector<HTMLElement>('[data-arena-dashboard]')!;
    for (const region of grid.querySelectorAll<HTMLElement>('[role="region"]')) {
      expect(region.querySelector('[role="status"][aria-busy="true"]')).not.toBeNull();
    }
    if (width === 1440) {
      const rows = Array.from(grid.querySelectorAll<HTMLElement>('[data-arena-dashboard-row]'));
      for (let i = 0; i < rows.length; i++) {
        rows[i].scrollIntoView({ block: 'center' });
        await matchVrtElementScreenshot(page.elementLocator(rows[i]), `arena-loading-row-${i}-${width}`);
      }
    } else {
      for (const title of ['Active people', 'Conversation starters', 'Popular people']) {
        const region = grid.querySelector<HTMLElement>(`[aria-label="${title}"]`)!;
        region.scrollIntoView({ block: 'center' });
        await matchVrtElementScreenshot(
          page.getByRole('region', { name: title, exact: true }),
          `arena-loading-${title.toLowerCase().replaceAll(' ', '-')}-${width}`,
        );
      }
    }
  });
});

describe('Arena post coverage selector', () => {
  it('matches the existing filter dropdown appearance', async () => {
    await renderForVRT(<ArenaSummaryCards isMuted={() => false} timeframe={TIMEFRAME.THIS_MONTH} reach="all" />, {
      viewport: { width: 1440, height: 900 },
    });
    await page.getByRole('button', { name: 'Posts with replies' }).click();
    await expect.element(page.getByRole('menuitem', { name: 'Replies' })).toHaveAttribute('aria-current', 'true');
    await matchVrtFrameScreenshot('arena-post-coverage-menu');
  });
  it.each([1440, 390])('switches between replies, tags and reposts at %s px', async (width) => {
    await renderForVRT(<ArenaSummaryCards isMuted={() => false} timeframe={TIMEFRAME.THIS_MONTH} reach="all" />, {
      viewport: { width, height: 900 },
    });
    await page.getByRole('button', { name: 'Posts with replies' }).click();
    await expect.element(page.getByRole('menuitem', { name: 'Replies' })).toHaveAttribute('aria-current', 'true');
    await page.getByRole('menuitem', { name: 'Tags' }).click();
    await expect.element(page.getByRole('button', { name: 'Posts with tags' })).toBeVisible();
    await expect.element(page.getByRole('img', { name: '3 posts with tags, 0 without tags' })).toBeVisible();
    await page.getByRole('button', { name: 'Posts with tags' }).click();
    await page.getByRole('menuitem', { name: 'Reposts' }).click();
    await expect.element(page.getByRole('img', { name: '2 posts with reposts, 1 without reposts' })).toBeVisible();
    await expect.element(page.getByText('Top reposter', { exact: true })).toBeVisible();
    await expect.element(page.getByText('1 repost', { exact: true })).toBeVisible();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    await matchVrtFrameScreenshot(`arena-post-coverage-reposts-${width}`);
  });
});
