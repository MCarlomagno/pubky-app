// Intentional import order — vi.hoisted + vi.mock factories rely on stable
// Vitest `__vi_import_N__` aliases; reordering causes a TDZ crash in
// @vitest/browser. Do not let `eslint --fix` reorder these imports.
/* eslint-disable simple-import-sort/imports */
import type { UseEntityTaggersResult } from '@/hooks/useEntityTaggers/useEntityTaggers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { matchVrtFrameScreenshot, renderForVRT } from '@/test-utils/vrt';
import { formatStableRelative } from '@/test-utils/vrt.clock';
import { VRT_VIEWPORT_DESKTOP, VRT_VIEWPORT_MOBILE } from '@/test-utils/vrt.viewports';
import { createZustandLikeHook } from '@/test-utils/stores';
import { Header } from '@/organisms/Header/Header';
import { Hot } from '@/templates/Feed/Hot/Hot';
import { page, server, userEvent } from 'vitest/browser';
import { TIMEFRAME } from '@/stores/hot/hot.types';

const muteState = vi.hoisted(() => ({
  allMuted: false,
  personConversation: false,
  threadConversation: false,
  empty: false,
}));

// Keep the deliberately randomized card rotations reproducible in screenshots.
let restoreRotationRandom: (() => void) | undefined;
beforeEach(async () => {
  const { useHotStore } = await import('@/stores/hot/hot.store');
  // Ranking People by popularity switches to All time. Reset that persisted
  // choice so the next case starts with the same explicit Everyone fixture.
  useHotStore.setState({ reach: 'all', timeframe: TIMEFRAME.THIS_MONTH, hasUserSetReach: true });
  muteState.allMuted = false;
  muteState.personConversation = false;
  muteState.threadConversation = false;
  muteState.empty = false;
  const random = vi.spyOn(Math, 'random').mockReturnValue(0.5);
  restoreRotationRandom = () => random.mockRestore();
});
afterEach(() => restoreRotationRandom?.());

// Browser-mode vi.mock factories run before top-level imports resolve and have
// no synchronous require(), so each factory loads its fixture via async import
// the first time the mocked module is consumed. The fixture modules are pure
// data so the per-factory cost is negligible.
const fixtures = vi.hoisted(async () => {
  const [postsModule, profilesModule, whoToFollowModule, navModule, hotTagsModule, mockApp] = await Promise.all([
    import('@/test/fixtures/feed/posts'),
    import('@/test/fixtures/feed/profiles'),
    import('@/test/fixtures/feed/whoToFollow'),
    import('@/test/fixtures/feed/feedNavigation'),
    import('@/test/fixtures/feed/hotTags'),
    import('@/test/mocks/feedApplication'),
  ]);
  const postsByCompositeId = new Map(postsModule.VRT_FEED_POSTS.map((post) => [post.compositeId, post]));
  const orderedCompositeIds = postsModule.VRT_FEED_POSTS.map((post) => post.compositeId);
  const compositeIdByUri = new Map(postsModule.VRT_FEED_POSTS.map((post) => [post.details.uri, post.compositeId]));
  // Extra replies are available to the thread reader without changing Arena rankings.
  const leadingReply = postsModule.VRT_FEED_POSTS.find((post) => post.relationships.replied)!;
  for (const [suffix, content, offset, parentUri] of [
    ['EARLIER', 'Earlier reply: keep the author and timestamp together.', -1000, leadingReply.relationships.replied],
    ['LATER', 'Later reply: both layouts deserve a mobile test.', 1000, leadingReply.relationships.replied],
    ['NESTED', 'Nested reply: agreed, especially on smaller screens.', 2000, leadingReply.details.uri],
  ] as const) {
    const postId = `0VRTREPLY${suffix}`;
    const compositeId = `${leadingReply.details.author}:${postId}`;
    const uri = `${leadingReply.details.uri.slice(0, leadingReply.details.uri.lastIndexOf('/') + 1)}${postId}`;
    postsByCompositeId.set(compositeId, {
      ...leadingReply,
      compositeId,
      postId,
      details: {
        ...leadingReply.details,
        id: postId,
        uri,
        content,
        indexed_at: leadingReply.details.indexed_at + offset,
      },
      relationships: { ...leadingReply.relationships, replied: parentUri },
      counts: { tags: 0, unique_tags: 0, replies: 0, reposts: 0 },
      tags: [],
    });
    compositeIdByUri.set(uri, compositeId);
  }
  const repliesByParent = new Map<string, string[]>();
  for (const post of [...postsByCompositeId.values()].sort((a, b) => a.details.indexed_at - b.details.indexed_at)) {
    const parentId = post.relationships.replied && compositeIdByUri.get(post.relationships.replied);
    if (parentId) repliesByParent.set(parentId, [...(repliesByParent.get(parentId) ?? []), post.compositeId]);
  }
  const viewerPubky = profilesModule.VRT_AUTHOR_PUBKYS.alice;
  const rawHotTags = [...hotTagsModule.VRT_HOT_TAGS];
  const hotTags = rawHotTags.map((tag) => ({ name: tag.label, count: tag.tagged_count }));
  return {
    postsByCompositeId,
    orderedCompositeIds,
    compositeIdByUri,
    repliesByParent,
    profiles: profilesModule.VRT_AUTHOR_PROFILES,
    viewerPubky,
    whoToFollow: whoToFollowModule.VRT_WHO_TO_FOLLOW,
    homeFilters: navModule.VRT_HOME_FILTERS,
    rawHotTags,
    hotTags,
    mockFeedApplication: mockApp.mockFeedApplication,
  };
});

vi.mock('next/navigation', () => {
  const router = {
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
  };
  const params = {};
  // These cases cover the existing controls; bare /arena now renders summary cards.
  const searchParams = new URLSearchParams('view=arena');
  return {
    useRouter: () => router,
    usePathname: () => '/arena',
    useSearchParams: () => searchParams,
    useParams: () => params,
  };
});

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: <T,>(fn: () => T | Promise<T>, _deps?: unknown[], initial?: T): T => {
    const result = fn();
    if (result instanceof Promise) return initial as T;
    return result;
  },
}));

vi.mock('@/stores/home/home.store', async () => {
  const f = await fixtures;
  return {
    useHomeStore: createZustandLikeHook({
      ...f.homeFilters,
      setLayout: vi.fn(),
      setSort: vi.fn(),
      setReach: vi.fn(),
      setContent: vi.fn(),
      reset: vi.fn(),
    }),
  };
});

vi.mock('@/stores/hot/hot.store', async () => {
  const { create } = await import('zustand');
  return {
    useHotStore: create<{
      reach: string;
      timeframe: string;
      hasUserSetReach: boolean;
      applyDefaultReach: (reach: string) => void;
      setReach: (reach: string) => void;
      setTimeframe: (timeframe: string) => void;
      reset: () => void;
    }>((set) => ({
      reach: 'all',
      timeframe: 'this_month',
      hasUserSetReach: true,
      applyDefaultReach: vi.fn((reach) => set({ reach, hasUserSetReach: false })),
      setReach: vi.fn((reach) => set({ reach, hasUserSetReach: true })),
      setTimeframe: vi.fn((timeframe) => set({ timeframe })),
      reset: vi.fn(() => set({ reach: 'all', timeframe: 'this_month' })),
    })),
  };
});

vi.mock('@/stores/auth/auth.store', async () => {
  const f = await fixtures;
  return {
    useAuthStore: createZustandLikeHook({
      currentUserPubky: f.viewerPubky,
      sessionExport: null,
      hasProfile: true,
      hasHydrated: true,
      isRestoringSession: false,
      selectCurrentUserPubky: () => f.viewerPubky,
    }),
  };
});

vi.mock('@/stores/onboarding/onboarding.store', () => ({
  useOnboardingStore: createZustandLikeHook({
    secretKey: null as string | null,
    showWelcomeDialog: false,
    setShowWelcomeDialog: () => {},
    hasHydrated: true,
  }),
}));

vi.mock('@/stores/migration/migration.store', () => ({
  useMigrationStore: createZustandLikeHook({
    wasDbReset: false,
    setWasDbReset: () => {},
  }),
}));

// MobileFooter (mounted by ContentLayout) pulls notification + local-files
// snapshots; return empty/zero state so the footer renders a neutral chrome.
vi.mock('@/stores/notification/notification.store', () => ({
  useNotificationStore: createZustandLikeHook({
    selectUnread: () => 0,
  }),
}));

vi.mock('@/stores/localFiles/localFiles.store', () => ({
  useLocalFilesStore: createZustandLikeHook({
    profile: null,
    posts: {} as Record<string, never>,
    articleCovers: {} as Record<string, never>,
  }),
}));

vi.mock('@/hooks/useKeyboardVisible/useKeyboardVisible', () => ({
  useKeyboardVisible: () => false,
}));

vi.mock('@/hooks/usePublicRoute/usePublicRoute', () => ({
  usePublicRoute: () => ({
    isPublicRoute: false,
    isCoreExploreRoute: true,
    isDynamicPublicRoute: false,
    isPublicExploreRoute: true,
  }),
}));

vi.mock('@/hooks/useStreamPagination/useStreamPagination', async () => {
  const f = await fixtures;
  const result = {
    postIds: f.orderedCompositeIds,
    loading: false,
    loadingMore: false,
    error: null,
    hasMore: false,
    loadMore: async () => {},
    refresh: async () => {},
    prependPosts: async () => {},
    removePosts: () => {},
  };
  const emptyResult = { ...result, postIds: [] };
  return { useStreamPagination: vi.fn(() => (muteState.empty ? emptyResult : result)) };
});

vi.mock('@/hooks/useUserStream/useUserStream', async () => {
  const f = await fixtures;
  // Compute these once so the mock returns stable references; new array
  // identities on every call cascade into useEffect deps and trigger render
  // loops. Powers HotActiveUsers + WhoToFollowSidebar.
  const usersSnapshot = f.whoToFollow.map((user, index) => ({
    ...user,
    counts: { ...user.counts, replies: (index + 1) * 30 },
  }));
  const userIdsSnapshot = f.whoToFollow.map((user) => user.id);
  const reply = [...f.postsByCompositeId.values()].find((post) => post.relationships.replied)!;
  const root = f.postsByCompositeId.get(f.compositeIdByUri.get(reply.relationships.replied!)!)!;
  const profile = f.profiles[root.details.author];
  const conversationUsers = [
    usersSnapshot[0],
    { ...usersSnapshot[1], id: profile.id, name: profile.name, avatarUrl: profile.image },
  ];

  const result = {
    users: usersSnapshot,
    userIds: userIdsSnapshot,
    isLoading: false,
    isLoadingMore: false,
    hasMore: false,
    error: null,
    loadMore: async () => {},
    refetch: async () => {},
  };
  return { useUserStream: () => (muteState.personConversation ? { ...result, users: conversationUsers } : result) };
});

vi.mock('@/controllers/search/search', async () => {
  const f = await fixtures;
  return {
    SearchController: { fetchUsersByTags: async () => f.whoToFollow.map((user) => ({ user_id: user.id, score: 1 })) },
  };
});

vi.mock('@/hooks/useMutedUsers/useMutedUsers', () => {
  const result = {
    mutedUserIds: [] as string[],
    mutedUserIdSet: new Set<string>(),
    isMuted: () => muteState.allMuted,
    isLoading: false,
  };
  return { useMutedUsers: () => result };
});

vi.mock('@/hooks/useFollowUser/useFollowUser', () => {
  const result = {
    toggleFollow: async () => {},
    isLoading: false,
    loadingAction: null as null,
    loadingUserId: null as null,
    isUserLoading: () => false,
    error: null as string | null,
  };
  return { useFollowUser: () => result };
});

vi.mock('@/hooks/useUnreadPosts/useUnreadPosts', () => {
  const result = { unreadPostIds: [] as string[], unreadCount: 0 };
  return { useUnreadPosts: () => result };
});

vi.mock('@/hooks/usePullToRefresh/usePullToRefresh', () => {
  const result = { state: 'idle' as const, pullDistance: 0 };
  return { usePullToRefresh: () => result };
});

vi.mock('@/hooks/useIsScrolledFromTop/useIsScrolledFromTop', () => ({
  useIsScrolledFromTop: () => false,
}));

vi.mock('@/hooks/usePostDetails/usePostDetails', async () => {
  const f = await fixtures;
  const EMPTY = { postDetails: null, isLoading: false } as const;
  const cache = new Map<string, { postDetails: unknown; isLoading: false }>();
  return {
    usePostDetails: (compositeId: string | null) => {
      if (!compositeId) return EMPTY;
      const cached = cache.get(compositeId);
      if (cached) return cached;
      const fixture = f.postsByCompositeId.get(compositeId);
      if (!fixture) {
        cache.set(compositeId, EMPTY);
        return EMPTY;
      }
      const result = {
        postDetails: { ...fixture.details, is_moderated: false, is_blurred: false },
        isLoading: false as const,
      };
      cache.set(compositeId, result);
      return result;
    },
  };
});

vi.mock('@/hooks/usePostCounts/usePostCounts', async () => {
  const f = await fixtures;
  const ZERO_COUNTS = { tags: 0, unique_tags: 0, replies: 0, reposts: 0 };
  const cache = new Map<string, { postCounts: typeof ZERO_COUNTS; isLoading: false }>();
  return {
    usePostCounts: (compositeId: string) => {
      const cached = cache.get(compositeId);
      if (cached) return cached;
      const fixture = f.postsByCompositeId.get(compositeId);
      const result = { postCounts: fixture?.counts ?? ZERO_COUNTS, isLoading: false as const };
      cache.set(compositeId, result);
      return result;
    },
  };
});

vi.mock('@/hooks/useBookmark/useBookmark', () => {
  const noopToggle = async () => {};
  const result = { isBookmarked: false, isLoading: false, isToggling: false, toggle: noopToggle };
  return { useBookmark: () => result };
});

vi.mock('@/hooks/useUserDetails/useUserDetails', async () => {
  const f = await fixtures;
  const EMPTY = { userDetails: null, isLoading: false } as const;
  const cache = new Map<string, { userDetails: unknown; isLoading: false }>();
  return {
    useUserDetails: (pubky: string | null | undefined) => {
      if (!pubky) return EMPTY;
      const cached = cache.get(pubky);
      if (cached) return cached;
      const profile = f.profiles[pubky] ?? null;
      const result = {
        userDetails: profile ? { ...profile, is_moderated: false, is_blurred: false } : null,
        isLoading: false as const,
      };
      cache.set(pubky, result);
      return result;
    },
  };
});

vi.mock('@/hooks/useAvatarUrl/useAvatarUrl', () => ({
  useAvatarUrl: (userDetails: { image: string | null } | null | undefined) => userDetails?.image ?? null,
}));

vi.mock('@/hooks/useRelativeTime/useRelativeTime', () => {
  const result = { formatRelativeTime: formatStableRelative };
  return { useRelativeTime: () => result };
});

vi.mock('@/hooks/useTtlSubscription/useTtlSubscription', () => {
  const noopRef = () => {};
  const result = { ref: noopRef };
  return { useTtlSubscription: () => result };
});

// Intentionally NOT mocked: the real `useElementHeight` uses ResizeObserver,
// which is available in Chromium. Mocking it with a fixed `height` value
// breaks layout — `PostThreadConnector` consumes that height, and because the
// connector sits in a flex row with the card under `align-items: stretch`, a
// hardcoded connector height stretches the card to match.

vi.mock('@/hooks/usePostHeaderVisibility/usePostHeaderVisibility', async () => {
  const f = await fixtures;
  const cache = new Map<
    string,
    { showRepostHeader: boolean; shouldShowPostHeader: boolean; originalPostId: string | null }
  >();
  return {
    usePostHeaderVisibility: (compositeId: string) => {
      const cached = cache.get(compositeId);
      if (cached) return cached;
      const result = {
        showRepostHeader: !!f.postsByCompositeId.get(compositeId)?.relationships.reposted,
        shouldShowPostHeader: true,
        originalPostId: null,
      };
      cache.set(compositeId, result);
      return result;
    },
  };
});

vi.mock('@/hooks/useEntityTags/useEntityTags', async () => {
  const f = await fixtures;
  const noopToggle = async () => {};
  const noopAdd = async () => ({ success: true });
  const isViewerTagger = () => false;
  const cache = new Map<string, unknown>();
  return {
    useEntityTags: (taggedId: string) => {
      const cached = cache.get(taggedId);
      if (cached) return cached;
      const fixture = f.postsByCompositeId.get(taggedId);
      const tags = (fixture?.tags ?? []).map((tag) => ({ ...tag, taggers_avatars: [] }));
      const result = {
        tags,
        count: tags.length,
        isLoading: false as const,
        isViewerTagger,
        handleTagToggle: noopToggle,
        handleTagAdd: noopAdd,
      };
      cache.set(taggedId, result);
      return result;
    },
  };
});

vi.mock('@/hooks/useEntityTaggers/useEntityTaggers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/useEntityTaggers/useEntityTaggers')>();
  const result: UseEntityTaggersResult = {
    taggerStates: new Map(),
    loadTaggers: async () => {},
    loadMoreTaggers: async () => {},
  };
  return { ...actual, useEntityTaggers: () => result };
});

vi.mock('@/hooks/useThreadReplies/useThreadReplies', async () => {
  const f = await fixtures;
  const expandAll = async () => {};
  return {
    useThreadReplies: (postId: string) => ({
      replyIds: f.repliesByParent.get(postId) ?? [],
      totalCount: f.repliesByParent.get(postId)?.length ?? 0,
      hasMore: false,
      showAll: true,
      isExpandingAll: false,
      expandAll,
    }),
  };
});

vi.mock('@/hooks/useNestedReplies/useNestedReplies', async () => {
  const f = await fixtures;
  const expandAll = async () => {};
  return {
    useNestedReplies: (postId: string) => ({
      nestedReplyIds: f.repliesByParent.get(postId) ?? [],
      replyCount: f.repliesByParent.get(postId)?.length ?? 0,
      hasNestedReplies: !!f.repliesByParent.get(postId)?.length,
      hasMoreReplies: false,
      showAll: true,
      isExpandingAll: false,
      expandAll,
    }),
  };
});

vi.mock('@/hooks/useAuthStatus/useAuthStatus', async () => {
  const types =
    (await import('@/hooks/useAuthStatus/useAuthStatus.types')) as typeof import('@/hooks/useAuthStatus/useAuthStatus.types');
  const result = {
    status: types.AuthStatus.AUTHENTICATED,
    isLoading: false,
    hasKeypair: true,
    hasProfile: true,
    isFullyAuthenticated: true,
  };
  return { useAuthStatus: () => result };
});

vi.mock('@/hooks/useCurrentUserProfile/useCurrentUserProfile', async () => {
  const f = await fixtures;
  const result = {
    userDetails: f.profiles[f.viewerPubky],
    currentUserPubky: f.viewerPubky,
    isLoading: false,
  };
  return { useCurrentUserProfile: () => result };
});

vi.mock('@/hooks/useCustomFeed/useCustomFeed', () => {
  const result = { feed: null, isLoading: false };
  return { useCustomFeed: () => result };
});

// Arena topics and the header SearchInput share the existing Hot tag hook.
vi.mock('@/hooks/useHotTags/useHotTags', async () => {
  const f = await fixtures;
  const result = {
    tags: f.hotTags,
    rawTags: f.rawHotTags.slice(0, 10),
    isLoading: false,
    error: null,
    refetch: async () => {},
  };
  return { useHotTags: vi.fn(() => result) };
});

// Arena nodes resolve native avatars through this hook; keep names stable
// from profile fixtures and skip IndexedDB/CDN avatar fetches.
vi.mock('@/hooks/useBulkUserAvatars/useBulkUserAvatars', async () => {
  const f = await fixtures;
  return {
    useBulkUserAvatars: () => ({
      usersMap: new Map(Object.entries(f.profiles).map(([id, profile]) => [id, { id, name: profile.name }])),
      getUsersWithAvatars: (ids: string[]) =>
        ids.map((id) => ({
          id,
          name: f.profiles[id as keyof typeof f.profiles]?.name,
          avatarUrl: undefined,
        })),
      isLoading: false,
    }),
  };
});

vi.mock('@/hooks/useSearchAutocomplete/useSearchAutocomplete', () => {
  const result = { tags: [], users: [], isLoading: false, error: null };
  return { useSearchAutocomplete: () => result };
});

vi.mock('@/hooks/useRequireAuth/useRequireAuth', () => ({
  useRequireAuth: () => ({
    requireAuth: (action: () => void) => action(),
    isAuthenticated: true,
    waitForAuth: async () => true,
  }),
}));

vi.mock('@/application/feed/feed', async () => {
  const f = await fixtures;
  return { FeedApplication: f.mockFeedApplication };
});

vi.mock('@/controllers/file/file', () => ({
  FileController: {
    getAvatarUrl: (userDetails: { image: string | null } | null | undefined) => userDetails?.image ?? null,
  },
}));

// The root layout mounts Header above Hot's page-specific ContentLayout.
function HotWithHeader() {
  return (
    <>
      <Header />
      <Hot />
    </>
  );
}

async function closeMobileFilters() {
  const backdrop = document.querySelector<HTMLElement>('[data-cy="side-drawer-left-overlay"] > div')!;
  await page.elementLocator(backdrop).click({ position: { x: window.innerWidth - 8, y: 100 } });
  await expect.poll(() => document.querySelector('[data-cy="side-drawer-left-overlay"]')).toBeNull();
}

function expectContendersToFit() {
  const floor = document.querySelector('[aria-label="Idea standings"]') as HTMLElement;
  const bounds = floor.getBoundingClientRect();
  const cards = [...floor.querySelectorAll('li > [data-slot="card"]')].map((node) => node.getBoundingClientRect());
  // Engines round fractional grid tracks differently, by much less than a pixel.
  const tolerance = 0.5;
  if (window.innerWidth < 640) {
    // Phones deliberately use three tilted cards, with the side cards clipped
    // at the viewport edges. Their bodies must remain readable without adding
    // horizontal document scrolling.
    expect(cards).toHaveLength(3);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
    for (const card of cards) {
      const visibleWidth = Math.min(card.right, window.innerWidth) - Math.max(card.left, 0);
      expect(visibleWidth / card.width).toBeGreaterThan(0.9);
      expect(card.top + card.height / 2).toBeGreaterThanOrEqual(bounds.top);
      expect(card.top + card.height / 2).toBeLessThanOrEqual(bounds.bottom);
    }
    return;
  }
  // The cluster deliberately overlaps cards, with #1 above its neighbors.
  for (const card of cards) {
    expect(card.left).toBeGreaterThanOrEqual(bounds.left - tolerance);
    expect(card.right).toBeLessThanOrEqual(bounds.right + tolerance);
    expect(card.bottom).toBeLessThanOrEqual(bounds.bottom + tolerance);
  }
}

describe('Hot — visual regression', () => {
  it.each([VRT_VIEWPORT_DESKTOP, VRT_VIEWPORT_MOBILE])('shows empty result recovery at $width px', async (viewport) => {
    const { useHotStore } = await import('@/stores/hot/hot.store');
    muteState.empty = true;
    useHotStore.setState({ reach: 'friends', timeframe: TIMEFRAME.TODAY });
    await renderForVRT(<HotWithHeader />, { viewport });
    if (viewport.width < 640) await page.getByRole('button', { name: 'Open filters' }).click();
    await page.getByRole('button', { name: 'Choose tag' }).click();
    await page.getByRole('button', { name: /^pubky tag/ }).click();
    if (viewport.width < 640) await closeMobileFilters();
    for (const name of ['Try Everyone', 'Expand timeframe', 'Clear topic']) {
      await expect.element(page.getByRole('button', { name, exact: true })).toBeVisible();
    }
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(viewport.width);
    await matchVrtFrameScreenshot(`hot-empty-${viewport.width}`);
    await page.getByRole('button', { name: 'Clear topic' }).click();
    await expect.element(page.getByRole('button', { name: 'Clear topic' })).not.toBeInTheDocument();
    await page.getByRole('button', { name: 'Try Everyone' }).click();
    expect(useHotStore.getState().reach).toBe('all');
    expect(useHotStore.getState().timeframe).toBe(TIMEFRAME.TODAY);
  });

  it.each([VRT_VIEWPORT_DESKTOP, VRT_VIEWPORT_MOBILE])(
    'opens the original post on the first card click and restores focus at $width px',
    async (viewport) => {
      await renderForVRT(<HotWithHeader />, { viewport });
      const f = await fixtures;
      for (const rank of [1, 2]) {
        const trigger = page.getByRole('button', { name: new RegExp(`^Rank ${rank},`) });
        const id = trigger.element().closest('[data-arena-post]')!.getAttribute('data-arena-post')!;
        const post = f.postsByCompositeId.get(id)!;
        const root = post.relationships.replied
          ? f.postsByCompositeId.get(f.compositeIdByUri.get(post.relationships.replied)!)!
          : post;
        // WebKit does not focus buttons on pointer clicks. Start with keyboard
        // focus so every engine checks the same focus-restoration contract.
        trigger.element().focus();
        await trigger.click();
        const dialog = page.getByRole('dialog', { name: 'Original Post', exact: true });
        await expect.element(dialog).toBeVisible();
        await expect.poll(() => dialog.element().textContent).toContain(root.details.content);
        const bounds = dialog.element().getBoundingClientRect();
        expect(bounds.left).toBeGreaterThanOrEqual(0);
        expect(bounds.right).toBeLessThanOrEqual(viewport.width);
        expect(bounds.bottom).toBeLessThanOrEqual(viewport.height);
        if (rank === 1) await matchVrtFrameScreenshot(`hot-post-dialog-${viewport.width}`);
        await dialog.getByRole('button', { name: 'Close', exact: true }).click();
        await expect.element(dialog).not.toBeInTheDocument();
        await expect.element(trigger).toHaveFocus();
      }
    },
  );

  it('maps My network to WoT for topics and untagged idea candidates', async () => {
    const { useHotStore } = await import('@/stores/hot/hot.store');
    const { useHotTags } = await import('@/hooks/useHotTags/useHotTags');
    const { useStreamPagination } = await import('@/hooks/useStreamPagination/useStreamPagination');
    const hotState = useHotStore.getState();
    const previousReach = hotState.reach;
    useHotStore.setState({ reach: 'network' });
    vi.mocked(useHotTags).mockClear();
    vi.mocked(useStreamPagination).mockClear();
    try {
      await renderForVRT(<HotWithHeader />, { viewport: VRT_VIEWPORT_DESKTOP });
      await expect.element(page.getByRole('button', { name: 'Reach: My network', exact: true })).toBeVisible();
      expect(useHotTags).toHaveBeenCalledWith(expect.objectContaining({ reach: 'wot' }));
      expect(useStreamPagination).toHaveBeenCalledWith(expect.objectContaining({ streamId: 'timeline:wot:all' }));
      await page.getByRole('button', { name: 'Choose tag' }).click();
      await page.getByRole('button', { name: /^pubky tag/ }).click();
      expect(useStreamPagination).toHaveBeenCalledWith(expect.objectContaining({ streamId: 'timeline:wot:all:pubky' }));
      await page.getByRole('button', { name: 'Choose tag' }).click();
      await page.getByRole('button', { name: 'Reset tag filter to all', exact: true }).click();
      expect(useStreamPagination).toHaveBeenCalledWith(expect.objectContaining({ streamId: 'timeline:wot:all' }));
    } finally {
      useHotStore.setState({ reach: previousReach });
    }
  });

  it('applies one timeframe to topics and posts while preserving the view', async () => {
    const { useHotStore } = await import('@/stores/hot/hot.store');
    const { useHotTags } = await import('@/hooks/useHotTags/useHotTags');
    const { useStreamPagination } = await import('@/hooks/useStreamPagination/useStreamPagination');
    const previousTimeframe = useHotStore.getState().timeframe;
    try {
      await renderForVRT(<HotWithHeader />, { viewport: VRT_VIEWPORT_DESKTOP });
      await expect.element(page.getByRole('button', { name: 'Ranking: Popular', exact: true })).toBeVisible();
      expect(document.querySelector('[aria-label="Arena filters"] a')).toBeNull();
      expect(
        [...document.querySelectorAll('[aria-label="Arena filters"] button[aria-label]')].map((button) =>
          button.getAttribute('aria-label'),
        ),
      ).toEqual([
        'Choose tag',
        'Ranking: Popular',
        'Content: Content',
        'Timeframe: This month',
        'Reach: Everyone',
        'Reset filters',
      ]);
      await page.getByRole('button', { name: 'Timeframe: This month', exact: true }).click();
      await expect
        .element(page.getByRole('menuitem', { name: 'This month', exact: true }))
        .toHaveAttribute('aria-current', 'true');
      await matchVrtFrameScreenshot('hot-post-window-menu');
      vi.mocked(useHotTags).mockClear();
      vi.mocked(useStreamPagination).mockClear();
      await page.getByRole('menuitem', { name: 'Today', exact: true }).click();
      await expect.element(page.getByRole('button', { name: 'Timeframe: Today', exact: true })).toBeVisible();
      expect(useHotTags).toHaveBeenCalledWith(expect.objectContaining({ timeframe: 'today' }));
      expect(useStreamPagination).toHaveBeenCalledWith(expect.objectContaining({ streamId: 'timeline:all:all' }));
      await expect
        .element(page.getByRole('tab', { name: 'Arena', exact: true }))
        .toHaveAttribute('aria-selected', 'true');
      await page.getByRole('button', { name: 'Timeframe: Today', exact: true }).click();
      vi.mocked(useHotTags).mockClear();
      vi.mocked(useStreamPagination).mockClear();
      await page.getByRole('menuitem', { name: 'All time', exact: true }).click();
      expect(useHotTags).toHaveBeenCalledWith(expect.objectContaining({ timeframe: 'all_time' }));
      expect(useStreamPagination).toHaveBeenCalledWith(
        expect.objectContaining({ streamId: 'total_engagement:all:all' }),
      );
      await page.getByRole('button', { name: 'Ranking: Popular', exact: true }).click();
      await expect
        .element(page.getByRole('menuitem', { name: 'Popular', exact: true }))
        .toHaveAttribute('aria-current', 'true');
      expect([...document.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent)).toEqual([
        'Popular',
        'Undiscovered',
        'Active',
        'Discussed',
        'Tagged',
        'Posted',
        'Reposted',
        'Recent',
      ]);
      expect(document.querySelector('[role="menu"] [role="separator"]')).toBeNull();
      await page.getByRole('menuitem', { name: 'Reposted', exact: true }).click();
      await expect.element(page.getByRole('button', { name: 'Ranking: Reposted', exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Ranking: Reposted', exact: true }).click();
      vi.mocked(useStreamPagination).mockClear();
      await page.getByRole('menuitem', { name: 'Recent', exact: true }).click();
      expect(useStreamPagination).toHaveBeenCalledWith(expect.objectContaining({ streamId: 'timeline:all:all' }));
      await expect.element(page.getByRole('button', { name: 'Ranking: Recent', exact: true })).toBeVisible();
      expect(document.querySelector('[aria-label="Idea standings"] [aria-label="Leading"]')).toBeNull();
    } finally {
      useHotStore.setState({ timeframe: previousTimeframe });
    }
  });

  it.each([
    ['desktop', VRT_VIEWPORT_DESKTOP],
    ['mobile', VRT_VIEWPORT_MOBILE],
  ] as const)('temporarily reveals muted posts at %s viewport', async (name, viewport) => {
    muteState.allMuted = true;
    await renderForVRT(<HotWithHeader />, { viewport });
    await expect.element(page.getByText('Posts are hidden by your mute settings.')).toBeVisible();
    expect(document.querySelector('[aria-label="Idea standings"]')).toBeNull();
    const showButton = page.getByRole('button', { name: 'Show Muted', exact: true });
    await expect.element(showButton).toBeVisible();
    await matchVrtFrameScreenshot(`hot-muted-${name}`);
    await showButton.click();
    await matchVrtFrameScreenshot(`hot-muted-revealed-${name}`);
    expectContendersToFit();
    if (viewport.width < 640) await page.getByRole('button', { name: 'Open filters', exact: true }).click();
    await page.getByRole('button', { name: 'Hide muted', exact: true }).click();
    if (viewport.width < 640) await closeMobileFilters();
    await expect.element(page.getByText('Posts are hidden by your mute settings.')).toBeVisible();
    expect(document.querySelector('[aria-label="Idea standings"]')).toBeNull();
    expect(muteState.allMuted).toBe(true);
  });

  it.each([
    ['desktop', VRT_VIEWPORT_DESKTOP],
    ['tablet', { width: 1024, height: 1000 }],
    ['mobile', VRT_VIEWPORT_MOBILE],
  ] as const)('renders active people at %s viewport', async (name, viewport) => {
    await renderForVRT(<HotWithHeader />, { viewport });
    if (viewport.width < 640) await page.getByRole('button', { name: 'Open filters', exact: true }).click();
    await page.getByRole('button', { name: 'Choose tag' }).click();
    await page.getByRole('button', { name: 'Reset tag filter to all', exact: true }).click();
    await page.getByRole('button', { name: 'Ranking: Popular' }).click();
    await page.getByRole('menuitem', { name: 'Active', exact: true }).click();
    await expect.element(page.getByRole('button', { name: 'Content: People' })).toBeVisible();
    if (viewport.width < 640) await closeMobileFilters();
    await expect.element(page.getByRole('list', { name: 'People standings' })).toBeVisible();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    const people = [...document.querySelectorAll<HTMLElement>('[data-arena-person]')];
    expect(people).toHaveLength(name === 'mobile' ? 3 : 5);
    for (const person of people) {
      const bounds = person.getBoundingClientRect();
      expect(bounds.left).toBeGreaterThanOrEqual(0);
      expect(bounds.right).toBeLessThanOrEqual(viewport.width);
      expect(person.querySelectorAll('[aria-label$="followers"]')).toHaveLength(1);
    }
    await matchVrtFrameScreenshot(`hot-people-${name}`);
    const portraits = people.map((person) => person.querySelector<HTMLElement>('[data-arena-person-portrait]')!);
    const avatars = portraits.map((portrait) => portrait.firstElementChild!);
    avatars.forEach((avatar, index) => {
      expect(Number(getComputedStyle(avatar).opacity)).toBeCloseTo(1 - index * 0.05);
    });
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      await page.elementLocator(people[0]).hover();
      const postButton = page.getByRole('button', { name: /^Open most popular post by/ }).first();
      await postButton.hover();
      const postButtonStyle = getComputedStyle(postButton.element());
      expect(postButtonStyle.color).toBe('rgb(255, 255, 255)');
      expect(postButtonStyle.borderTopColor).toBe('rgb(255, 255, 255)');
      await page.elementLocator(people[1]).hover();
      expect(getComputedStyle(avatars[1]).opacity).toBe('1');
      await page.getByRole('tab', { name: 'Arena', exact: true }).hover();
      expect(getComputedStyle(avatars[1]).opacity).toBe('0.95');
    }
    await page.elementLocator(people[1]).click();
    await page.getByRole('tab', { name: 'Arena', exact: true }).hover();
    await expect.element(page.elementLocator(people[1])).toHaveAttribute('aria-pressed', 'true');
    expect(getComputedStyle(avatars[1]).opacity).toBe('0.95');
    expect(getComputedStyle(portraits[0]).outlineStyle).toBe('none');
    expect(getComputedStyle(portraits[1]).outlineStyle).toBe('none');
    await page.elementLocator(people[0]).click();
    if (viewport.width < 640) await page.getByRole('button', { name: 'Open filters', exact: true }).click();
    await page.getByRole('button', { name: 'Ranking: Active' }).click();
    await page.getByRole('menuitem', { name: 'Popular', exact: true }).click();
    if (viewport.width < 640) await closeMobileFilters();
    const f = await fixtures;
    const mostFollowed = [...f.whoToFollow].sort((a, b) => (b.counts?.followers ?? 0) - (a.counts?.followers ?? 0))[0];
    await expect
      .element(page.getByRole('button', { name: `Rank 1, ${mostFollowed.name}. Show most popular post` }))
      .toBeVisible();
    if (viewport.width < 640) await page.getByRole('button', { name: 'Open filters', exact: true }).click();
    await page.getByRole('button', { name: 'Ranking: Popular' }).click();
    await page.getByRole('menuitem', { name: 'Discussed', exact: true }).click();
    await expect.element(page.getByRole('button', { name: 'Content: People' })).toBeVisible();
    if (viewport.width < 640) await closeMobileFilters();
    await expect
      .element(page.getByRole('button', { name: `Rank 1, ${f.whoToFollow[4].name}. Show most popular post` }))
      .toBeVisible();
    if (name === 'mobile') await matchVrtFrameScreenshot('hot-people-replies-mobile');
  });

  it.each([
    ['desktop', VRT_VIEWPORT_DESKTOP],
    ['mobile', VRT_VIEWPORT_MOBILE],
  ] as const)('shows a selected person’s popular post and leading reply at %s viewport', async (name, viewport) => {
    muteState.personConversation = true;
    await renderForVRT(<HotWithHeader />, { viewport });
    if (viewport.width < 640) await page.getByRole('button', { name: 'Open filters', exact: true }).click();
    await page.getByRole('button', { name: 'Choose tag' }).click();
    await page.getByRole('button', { name: 'Reset tag filter to all', exact: true }).click();
    await page.getByRole('button', { name: 'Ranking: Popular' }).click();
    await page.getByRole('menuitem', { name: 'Active', exact: true }).click();
    if (viewport.width < 640) await closeMobileFilters();
    const f = await fixtures;
    const reply = [...f.postsByCompositeId.values()].find((post) => post.relationships.replied)!;
    const root = f.postsByCompositeId.get(f.compositeIdByUri.get(reply.relationships.replied!)!)!;
    const selected = page.getByRole('button', {
      name: `Rank 2, ${f.profiles[root.details.author].name}. Show most popular post`,
    });
    await selected.click();
    await expect.element(selected).toHaveAttribute('aria-pressed', 'true');
    await selected.hover();
    const openPost = page.getByRole('button', {
      name: `Open most popular post by ${f.profiles[root.details.author].name}`,
    });
    openPost.element().focus();
    await openPost.click();
    const dialog = page.getByRole('dialog', { name: `Popular post by ${f.profiles[root.details.author].name}` });
    await expect.element(dialog).toBeVisible();
    await page.getByRole('button', { name: 'Show leading reply', exact: true }).click();
    await expect
      .poll(
        () =>
          page
            .getByRole('region', {
              name: `POPULAR POST BY ${f.profiles[root.details.author].name}`.toUpperCase(),
              exact: true,
            })
            .element().textContent,
      )
      .toContain(root.details.content);
    await expect
      .poll(() => page.getByRole('region', { name: 'Replies', exact: true }).element().textContent)
      .toContain(reply.details.content);
    await expect.element(page.getByRole('button', { name: /^Show all \d+ replies$/ })).toBeVisible();
    await matchVrtFrameScreenshot(`hot-person-conversation-${name}`);
    await userEvent.keyboard('{Escape}');
    await expect.element(openPost).toHaveFocus();
    await page.getByRole('button', { name: `Rank 1, ${f.whoToFollow[0].name}. Show most popular post` }).hover();
    await page.getByRole('button', { name: `Open most popular post by ${f.whoToFollow[0].name}` }).click();
    // This fixture person only authored a reply, so selecting them clears the previous conversation.
    await expect.element(page.getByText('This person has no posts in this timeframe.', { exact: true })).toBeVisible();
    expect(document.querySelector('[aria-label^="POPULAR POST BY "]')).toBeNull();
    expect(document.querySelector('[aria-label="Replies"]')).toBeNull();
  });

  it('connects the selected tag to people portraits without rectangular gaps', async () => {
    await renderForVRT(<HotWithHeader />, { viewport: VRT_VIEWPORT_DESKTOP });
    await page.getByRole('button', { name: 'Choose tag' }).click();
    await page.getByRole('button', { name: /^pubky tag/ }).click();
    await page.getByRole('button', { name: 'Ranking: Popular' }).click();
    await page.getByRole('menuitem', { name: 'Active', exact: true }).click();
    await expect.element(page.getByRole('list', { name: 'People standings' })).toBeVisible();
    await expect.poll(() => document.querySelectorAll('[data-arena-connection]').length).toBe(5);
    const masks = [...document.querySelectorAll('mask rect[fill="black"]')];
    expect(masks).toHaveLength(5);
    for (const mask of masks) {
      const width = Number(mask.getAttribute('width'));
      expect(width).toBeLessThanOrEqual(105);
      expect(Number(mask.getAttribute('rx'))).toBe(width / 2);
    }
    await matchVrtFrameScreenshot('hot-people-connections');
  });

  it('renders Arena at desktop viewport', async () => {
    await renderForVRT(<HotWithHeader />, { viewport: VRT_VIEWPORT_DESKTOP });
    await expect
      .element(page.getByRole('tab', { name: 'Arena', exact: true }))
      .toHaveAttribute('aria-selected', 'true');
    const tabs = document.querySelector('[aria-label="Arena views"]')!.getBoundingClientRect();
    const filters = document.querySelector('[aria-label="Arena filters"]')!.getBoundingClientRect();
    expect(filters.left).toBeGreaterThan(tabs.right);
    expect(Math.abs(tabs.top + tabs.height / 2 - filters.top - filters.height / 2)).toBeLessThan(2);
    expectContendersToFit();
    await matchVrtFrameScreenshot('hot-desktop');
  });

  it('renders Arena at mobile viewport', async () => {
    await renderForVRT(<HotWithHeader />, { viewport: VRT_VIEWPORT_MOBILE });
    expectContendersToFit();
    await matchVrtFrameScreenshot('hot-mobile');
    await page.getByRole('button', { name: 'Open filters', exact: true }).click();
    await page.getByRole('button', { name: 'Timeframe: This month', exact: true }).click();
    await matchVrtFrameScreenshot('hot-mobile-menu');
  });

  it('opens the mobile controls without an Awards button in the drawer', async () => {
    await renderForVRT(<HotWithHeader />, { viewport: VRT_VIEWPORT_MOBILE });
    await expect
      .element(page.getByRole('tab', { name: 'Arena', exact: true }))
      .toHaveAttribute('aria-selected', 'true');
    await page.getByRole('button', { name: 'Open filters', exact: true }).click();
    await expect.element(page.getByRole('button', { name: 'Timeframe: This month', exact: true })).toBeVisible();
    await expect.element(page.getByRole('button', { name: 'Awards', exact: true })).not.toBeInTheDocument();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(VRT_VIEWPORT_MOBILE.width);
  });

  it.each([375, 900, 1024])('keeps cards and controls inside the %ipx viewport', async (width) => {
    await renderForVRT(<HotWithHeader />, { viewport: { width, height: 1000 } });
    expectContendersToFit();
    const floor = document.querySelector('[aria-label="Idea standings"]') as HTMLElement;
    const cards = [...floor.querySelectorAll('li > [data-slot="card"]')];
    const controls = [...document.querySelectorAll('[aria-label="Arena filters"] button')];
    for (const node of [...(width < 640 ? [] : cards), ...controls]) {
      const bounds = node.getBoundingClientRect();
      expect(bounds.left).toBeGreaterThanOrEqual(-0.5);
      expect(bounds.right).toBeLessThanOrEqual(width + 0.5);
    }
    if (width >= 640 && width <= 900) {
      for (const card of cards) {
        expect(getComputedStyle(card).transform).toBe('none');
        expect(card.getBoundingClientRect().width).toBeGreaterThan(250);
      }
    }
  });

  it.each([
    ['desktop', VRT_VIEWPORT_DESKTOP],
    ['mobile', VRT_VIEWPORT_MOBILE],
  ] as const)('renders all replies inside the Arena popup on %s', async (name, viewport) => {
    muteState.threadConversation = true;
    await renderForVRT(<HotWithHeader />, { viewport });
    await page.getByRole('button', { name: /Rank \d+, .*Hot take: a feed reads better/ }).click();
    await page.getByRole('button', { name: 'Show leading reply', exact: true }).click();
    await expect.element(page.getByRole('heading', { name: /^Leading Reply\b/ })).toBeVisible();
    await expect
      .poll(() => page.getByRole('region', { name: 'Replies', exact: true }).element().textContent)
      .toContain('@bran disagree — putting them under the author keeps reading flow uninterrupted on mobile.');
    await page.getByRole('button', { name: /^Show all \d+ replies$/ }).click();
    const dialog = page.getByRole('dialog');
    await expect.element(dialog.getByRole('feed')).toBeVisible();
    await expect.element(dialog.getByRole('heading', { name: /^Leading Reply\b/ })).not.toBeInTheDocument();
    const feed = dialog.getByRole('feed').element();
    const replies = [...feed.querySelectorAll(':scope > [role="article"]')];
    expect(replies).toHaveLength(3);
    expect(replies[0].textContent).toContain('Earlier reply: keep the author and timestamp together.');
    expect(replies[1].textContent).toContain('@bran disagree');
    expect(replies[1].textContent).toContain('Nested reply: agreed, especially on smaller screens.');
    expect(replies[2].textContent).toContain('Later reply: both layouts deserve a mobile test.');
    const { useRouter } = await import('next/navigation');
    vi.mocked(useRouter().push).mockClear();
    await page.getByText('Earlier reply: keep the author and timestamp together.', { exact: true }).click();
    await expect.element(dialog).toBeVisible();
    expect(useRouter().push).not.toHaveBeenCalled();
    const bounds = dialog.element().getBoundingClientRect();
    expect(bounds.left).toBeGreaterThanOrEqual(0);
    expect(bounds.right).toBeLessThanOrEqual(viewport.width);
    expect(dialog.element().scrollWidth).toBeLessThanOrEqual(dialog.element().clientWidth);
    for (const reply of feed.querySelectorAll('[data-cy="thread-reply"]')) {
      expect(reply.getBoundingClientRect().right).toBeLessThanOrEqual(bounds.right);
    }
    await dialog.getByRole('button', { name: 'Collapse all replies', exact: true }).click();
    await expect.element(dialog.getByRole('button', { name: 'Expand all replies', exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Expand all replies', exact: true }).click();
    await expect
      .element(dialog.getByText('Nested reply: agreed, especially on smaller screens.', { exact: true }))
      .toBeVisible();
    await page.screenshot({ path: `../../../../.vitest-attachments/arena-thread-${name}-${server.browser}.png` });
  });

  it('keeps all ten tablet contenders and their stats inside the standings', async () => {
    await renderForVRT(<HotWithHeader />, { viewport: { width: 768, height: 1024 } });
    expectContendersToFit();
    const floor = document.querySelector('[aria-label="Idea standings"]') as HTMLElement;
    const contenders = [...floor.querySelectorAll('li')];
    expect(contenders).toHaveLength(10);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    await matchVrtFrameScreenshot('hot-tablet');
  });

  it('keeps a hovered side contender clear of the topic tags', async () => {
    await renderForVRT(<HotWithHeader />, { viewport: { width: 1487, height: 1058 } });
    await page.getByRole('button', { name: 'Choose tag' }).click();
    await page.getByRole('button', { name: /^pubky tag/ }).click();
    const contender = document.querySelector('[aria-label="Idea standings"] [data-position="2"] button') as HTMLElement;
    await page.elementLocator(contender).hover();
    await expect.element(page.elementLocator(contender.closest('li')!)).toHaveAttribute('data-arena-spotlight', 'true');
    const topic = document.querySelector('[data-arena-selected-topic]') as HTMLElement;
    expect(contender.getBoundingClientRect().left).toBeGreaterThan(topic.getBoundingClientRect().right);
    await matchVrtFrameScreenshot('hot-selected-side');
  });

  it('renders the hot discovery page in light mode at desktop viewport', async () => {
    await renderForVRT(<HotWithHeader />, { viewport: VRT_VIEWPORT_DESKTOP, theme: 'light' });
    await matchVrtFrameScreenshot('hot-light-desktop');
  });

  it('renders the hot discovery page in light mode at mobile viewport', async () => {
    await renderForVRT(<HotWithHeader />, { viewport: VRT_VIEWPORT_MOBILE, theme: 'light' });
    await matchVrtFrameScreenshot('hot-light-mobile');
  });
});

// Arena reads the same deterministic persisted-post fixture boundary as the native cards.
vi.mock('@/hooks/useArenaIdeas/useArenaIdeas', async () => {
  const f = await fixtures;
  return {
    useArenaIdeas: (ids: string[]) => ({
      loading: false,
      ideas: ids.flatMap((id) => {
        const post = f.postsByCompositeId.get(id);
        return post
          ? [
              {
                id,
                author: post.details.author,
                preview: post.details.content,
                kind: post.details.kind,
                indexedAt: post.details.indexed_at,
                tags:
                  muteState.threadConversation && post.details.content.startsWith('Hot take:') ? 999 : post.counts.tags,
                replies: post.counts.replies,
                reposts: post.counts.reposts,
                replyTo: post.relationships.replied
                  ? (f.compositeIdByUri.get(post.relationships.replied) ?? null)
                  : null,
              },
            ]
          : [];
      }),
      error: null,
    }),
  };
});
