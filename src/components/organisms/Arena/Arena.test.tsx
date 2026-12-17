import { act, fireEvent, render as rtlRender, type RenderOptions, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/atoms/Tooltip/Tooltip';
import type { useArenaPeople } from '@/hooks/useArenaPeople/useArenaPeople';
import type { useArenaPersonPost } from '@/hooks/useArenaPersonPost/useArenaPersonPost';
import type { useArenaUndiscoveredPeople } from '@/hooks/useArenaUndiscoveredPeople/useArenaUndiscoveredPeople';
import type { useArenaUndiscoveredTags } from '@/hooks/useArenaUndiscoveredTags/useArenaUndiscoveredTags';
import type { UseBulkUserAvatarsResult } from '@/hooks/useBulkUserAvatars/useBulkUserAvatars.types';
import type { UseHotTagsResult } from '@/hooks/useHotTags/useHotTags.types';
import type { UseStreamPaginationResult } from '@/hooks/useStreamPagination/useStreamPagination.types';
import type { ArenaIdea } from '@/libs/arena/arena';
import { useAuthStore } from '@/stores/auth/auth.store';
import { REACH } from '@/stores/home/home.types';
import { useHotStore } from '@/stores/hot/hot.store';
import { TIMEFRAME } from '@/stores/hot/hot.types';
import { mockSession } from '@/test-utils/pubky';
import { Arena } from './Arena';

const render = (ui: ReactNode, options?: RenderOptions) => rtlRender(ui, { wrapper: TooltipProvider, ...options });

const mocks = vi.hoisted(() => ({
  personPost: vi.fn<typeof useArenaPersonPost>(),
  people: vi.fn<() => ReturnType<typeof useArenaPeople>>(),
  recentPeople: vi.fn<() => ReturnType<typeof useArenaPeople>>(),
  undiscoveredPeople: vi.fn<typeof useArenaUndiscoveredPeople>(),
  undiscoveredTags: vi.fn<typeof useArenaUndiscoveredTags>(),
  hotTags: vi.fn<() => UseHotTagsResult>(),
  profileStats: vi.fn(),
  stream: vi.fn<() => UseStreamPaginationResult>(),
  avatars: vi.fn<(ids: string[]) => UseBulkUserAvatarsResult>(),
  ideas: vi.fn<() => { ideas: ArenaIdea[]; error: string | null; loading?: boolean }>(),
  isMuted: vi.fn<(id: string) => boolean>(),
  isMobile: vi.fn<() => boolean>(),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/arena',
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/hooks/useBulkUserAvatars/useBulkUserAvatars', () => ({ useBulkUserAvatars: mocks.avatars }));
vi.mock('@/hooks/useMutedUsers/useMutedUsers', () => ({ useMutedUsers: () => ({ isMuted: mocks.isMuted }) }));
vi.mock('@/hooks/useHotTags/useHotTags', () => ({ useHotTags: mocks.hotTags }));
vi.mock('@/hooks/useProfileStats/useProfileStats', () => ({ useProfileStats: mocks.profileStats }));
vi.mock('@/hooks/useStreamPagination/useStreamPagination', () => ({ useStreamPagination: mocks.stream }));
vi.mock('@/hooks/useArenaPersonPost/useArenaPersonPost', () => ({ useArenaPersonPost: mocks.personPost }));
vi.mock('@/hooks/useArenaPeople/useArenaPeople', () => ({ useArenaPeople: mocks.people }));
vi.mock('@/hooks/useArenaRecentPeople/useArenaRecentPeople', () => ({ useArenaRecentPeople: mocks.recentPeople }));
vi.mock('@/hooks/useArenaUndiscoveredPeople/useArenaUndiscoveredPeople', () => ({
  useArenaUndiscoveredPeople: mocks.undiscoveredPeople,
}));
vi.mock('@/hooks/useArenaUndiscoveredTags/useArenaUndiscoveredTags', () => ({
  useArenaUndiscoveredTags: mocks.undiscoveredTags,
}));
vi.mock('@/hooks/useArenaIdeas/useArenaIdeas', () => ({ useArenaIdeas: mocks.ideas }));
vi.mock('@/hooks/useIsMobile/useIsMobile', () => ({ useIsMobile: mocks.isMobile }));
vi.mock('./ArenaGraph', () => ({
  ArenaPostGraph: ({
    ideas,
    selectedId,
    onSelect,
  }: {
    ideas: ArenaIdea[];
    selectedId?: string;
    onSelect: (id: string) => void;
  }) => (
    <div aria-label="Graph projection" data-testid="graph-projection" data-selected={selectedId}>
      {ideas.map((idea) => (
        <button key={idea.id} onClick={() => onSelect(idea.id)}>
          {idea.preview}
        </button>
      ))}
    </div>
  ),
  ArenaPeopleGraph: () => <div>People graph</div>,
  ArenaTagsGraph: ({ topics, onTopic }: { topics: { label: string }[]; onTopic: (label: string) => void }) => (
    <div data-testid="tags-graph">
      {topics.map((tag) => (
        <button key={tag.label} onClick={() => onTopic(tag.label)}>
          {tag.label}
        </button>
      ))}
    </div>
  ),
}));
vi.mock('@/hooks/useRequireAuth/useRequireAuth', () => ({
  useRequireAuth: () => ({ requireAuth: (onAuthenticated: () => void) => onAuthenticated() }),
}));

function chooseAll() {
  fireEvent.click(screen.getByRole('button', { name: 'Choose tag' }));
  fireEvent.click(screen.getByRole('button', { name: 'Reset tag filter to all' }));
}

async function chooseView(layout: string) {
  const params = new URLSearchParams(window.location.search);
  const view = layout === 'Graph' ? 'graph' : 'arena';
  params.set('view', view);
  params.set('tab', view);
  await act(async () => {
    window.history.replaceState(null, '', `/arena?${params}`);
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
}

describe('Arena filters and topic standings', () => {
  afterEach(() => vi.unstubAllGlobals());
  beforeEach(() => {
    window.history.replaceState(null, '', '/arena');
    mocks.isMobile.mockReturnValue(false);
    vi.stubGlobal(
      'matchMedia',
      vi.fn((media: string) => ({
        matches: false,
        media,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    );
    mocks.personPost.mockReturnValue({ post: undefined, loading: false, error: null, retry: vi.fn() });
    mocks.people.mockReturnValue({ users: [], loading: false, error: null, retry: vi.fn() });
    mocks.recentPeople.mockReturnValue({ users: [], loading: false, error: null, retry: vi.fn() });
    mocks.undiscoveredPeople.mockReturnValue({ users: [], loading: false, error: null, retry: vi.fn() });
    mocks.undiscoveredTags.mockReturnValue({ topics: [], loading: false, error: null, retry: vi.fn() });
    mocks.isMuted.mockReturnValue(false);
    mocks.profileStats.mockReturnValue({
      stats: { followers: 10, following: 10 },
      isLoading: false,
    });
    mocks.ideas.mockReturnValue({ ideas: [], error: null });
    mocks.avatars.mockReturnValue({
      usersMap: new Map(),
      getUsersWithAvatars: (ids) => ids.map((id) => ({ id, name: id })),
      isLoading: false,
    });
    useAuthStore.setState({ currentUserPubky: null, session: null, sessionReference: null, restoreStatus: 'idle' });
    useHotStore.setState({ reach: REACH.ALL, timeframe: TIMEFRAME.THIS_MONTH, hasUserSetReach: false });
    mocks.hotTags.mockReturnValue({
      tags: [{ name: 'pubky', count: 10 }],
      rawTags: [{ label: 'pubky', tagged_count: 10, taggers_count: 1, taggers_id: [] }],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    mocks.stream.mockReturnValue({
      postIds: [],
      loading: false,
      loadingMore: false,
      error: null,
      hasMore: false,
      loadMore: vi.fn(),
      refresh: vi.fn(),
      prependPosts: vi.fn(),
      prependOptimisticPosts: vi.fn(),
      removePosts: vi.fn(),
      removePostsOptimistically: vi.fn(),
    });
  });

  function setMutedPost(overrides: Partial<ArenaIdea> = {}) {
    mocks.isMuted.mockImplementation((id) => id === 'muted');
    mocks.ideas.mockReturnValue({
      ideas: [
        {
          id: 'muted:post',
          author: 'muted',
          preview: 'A hidden idea',
          kind: 'short',
          indexedAt: Date.now(),
          tags: 1,
          replies: 0,
          reposts: 0,
          replyTo: null,
          ...overrides,
        },
      ],
      error: null,
    });
  }

  it.each(['idle', 'reauth-required', 'temporary-error'] as const)(
    'uses Everyone despite a saved Friends filter when the account is unavailable after %s',
    (restoreStatus) => {
      useAuthStore.setState({ currentUserPubky: 'viewer', session: null, sessionReference: null, restoreStatus });
      window.history.replaceState(null, '', '/arena?view=arena&reach=friends');
      useHotStore.setState({ reach: REACH.FRIENDS, hasUserSetReach: true });
      const { rerender } = render(<Arena selectedView="arena" />);
      expect(screen.getByRole('button', { name: 'Reach: Everyone' })).toBeVisible();
      expect(mocks.stream).toHaveBeenLastCalledWith(expect.objectContaining({ streamId: 'timeline:all:all' }));

      rerender(<Arena selectedView="graph" />);
      expect(screen.getByRole('button', { name: 'Reach: Everyone' })).toBeVisible();
      expect(mocks.stream).toHaveBeenLastCalledWith(expect.objectContaining({ streamId: 'timeline:all:all' }));
      expect(useAuthStore.getState().currentUserPubky).toBe('viewer');
    },
  );

  it.each(['arena', 'graph'] as const)('defaults %s to All tags even when trending tags change', (view) => {
    window.history.replaceState(null, '', `/arena?tab=${view}`);
    const { rerender } = render(<Arena selectedView={view} />);
    expect(screen.getByRole('button', { name: 'Choose tag' })).toHaveTextContent('All tags');
    expect(mocks.stream).toHaveBeenLastCalledWith(expect.objectContaining({ streamId: 'timeline:all:all' }));
    mocks.hotTags.mockReturnValue({
      ...mocks.hotTags(),
      rawTags: [{ label: 'different', tagged_count: 20, taggers_count: 0, taggers_id: [] }],
    });
    rerender(<Arena selectedView={view} />);
    expect(screen.getByRole('button', { name: 'Choose tag' })).toHaveTextContent('All tags');
    expect(mocks.stream).toHaveBeenLastCalledWith(expect.objectContaining({ streamId: 'timeline:all:all' }));
  });

  it.each(['content-first', 'ranking-first'])(
    'loads undiscovered tags only for the requested filter combination (%s)',
    async (order) => {
      const user = userEvent.setup();
      render(<Arena />);
      expect(mocks.undiscoveredTags).not.toHaveBeenCalled();
      const chooseTags = async () => {
        await user.click(screen.getByRole('button', { name: 'Content: Content' }));
        await user.click(screen.getByRole('menuitem', { name: 'Tags' }));
      };
      const chooseUndiscovered = async () => {
        await user.click(screen.getByRole('button', { name: 'Ranking: Popular' }));
        await user.click(screen.getByRole('menuitem', { name: 'Undiscovered' }));
      };
      await (order === 'content-first' ? chooseTags() : chooseUndiscovered());
      expect(mocks.undiscoveredTags).not.toHaveBeenCalled();
      await (order === 'content-first' ? chooseUndiscovered() : chooseTags());
      expect(mocks.undiscoveredTags).toHaveBeenLastCalledWith(
        expect.objectContaining({ reach: REACH.ALL, timeframe: TIMEFRAME.THIS_MONTH }),
      );
      expect(screen.getByRole('button', { name: 'Ranking: Undiscovered' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Content: Tags' })).toBeInTheDocument();
      expect(screen.getByText('No undiscovered tags found for these filters.')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Ranking: Undiscovered' }));
      mocks.undiscoveredTags.mockClear();
      await user.click(screen.getByRole('menuitem', { name: 'Popular' }));
      expect(mocks.undiscoveredTags).not.toHaveBeenCalled();
    },
  );

  it.each(['arena', 'graph'] as const)(
    'restores Undiscovered Tags in %s independently of the popular-tag query',
    async (view) => {
      window.history.replaceState(
        null,
        '',
        `/arena?tab=${view}&view=${view}&content=arena-tags&ranking=gems&timeframe=today`,
      );
      mocks.hotTags.mockReturnValue({
        ...mocks.hotTags(),
        rawTags: [],
        error: 'Popular tags unavailable',
        isLoading: false,
      });
      mocks.undiscoveredTags.mockReturnValue({
        topics: [{ label: 'rare', tagged_count: 2, taggers_id: [], taggers_count: 0, score: 19 }],
        loading: false,
        error: null,
        retry: vi.fn(),
      });
      const user = userEvent.setup();
      render(<Arena selectedView={view} />);
      expect(screen.getByRole('button', { name: 'Ranking: Undiscovered' })).toBeInTheDocument();
      const tag =
        view === 'graph'
          ? await screen.findByRole('button', { name: 'rare' })
          : screen.getByRole('button', { name: 'rare tag (2 posts)' });
      if (view === 'arena') expect(screen.getByLabelText('19 popularity points')).toBeInTheDocument();
      await user.click(tag);
      expect(screen.getByRole('button', { name: 'Ranking: Popular' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Content: Content' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Choose tag' })).toHaveTextContent('rare');
    },
  );

  it('shows the top ten tags connected to the timeframe without loading posts in Tags mode', async () => {
    const user = userEvent.setup();
    mocks.hotTags.mockReturnValue({
      ...mocks.hotTags(),
      rawTags: Array.from({ length: 12 }, (_, index) => ({
        label: `topic${index}`,
        tagged_count: 30 - index,
        taggers_count: 0,
        taggers_id: [],
      })),
    });
    const { container } = render(<Arena />);
    await user.click(screen.getByRole('button', { name: 'Content: Content' }));
    mocks.stream.mockClear();
    await user.click(screen.getByRole('menuitem', { name: 'Tags' }));
    expect(screen.getByRole('list', { name: 'Tag standings' }).children).toHaveLength(10);
    expect(screen.getByRole('button', { name: 'Timeframe: This month' })).toBeInTheDocument();
    expect(screen.getByTestId('arena-tag-connectors')).toBeInTheDocument();
    expect(container.querySelector('[data-arena-post]')).toBeNull();
    expect(mocks.stream).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Ranking: Popular' }));
    expect(screen.getByRole('menuitem', { name: 'Popular' })).not.toHaveAttribute('aria-disabled', 'true');
    for (const label of ['Active', 'Discussed', 'Tagged', 'Posted', 'Reposted', 'Recent']) {
      expect(screen.getByRole('menuitem', { name: label })).toHaveAttribute('aria-disabled', 'true');
    }
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Timeframe: This month' }));
    await user.click(screen.getByRole('menuitem', { name: 'Today' }));
    expect(screen.getByRole('button', { name: 'Timeframe: Today' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'topic0 tag (30 posts)' }));
    expect(screen.queryByRole('list', { name: 'Tag standings' })).not.toBeInTheDocument();
    expect(mocks.stream).toHaveBeenCalled();
    expect(screen.getByRole('group', { name: 'Selected tag' })).toHaveTextContent('topic0');
    expect(screen.getByRole('button', { name: 'Content: Content' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Timeframe: Today' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'topic0 topic content' })).not.toBeInTheDocument();
  }, 15_000);

  it('shows the people who used each top tag on posts', async () => {
    const user = userEvent.setup();
    mocks.hotTags.mockReturnValue({
      ...mocks.hotTags(),
      rawTags: Array.from({ length: 10 }, (_, index) => ({
        label: `topic${index}`,
        tagged_count: 30 - index,
        taggers_count: 3,
        taggers_id: [`tagger${index}a`, `tagger${index}b`, `tagger${index}c`],
      })),
    });
    render(<Arena />);
    await user.click(screen.getByRole('button', { name: 'Content: Content' }));
    await user.click(screen.getByRole('menuitem', { name: 'Tags' }));

    expect(screen.getAllByRole('group', { name: /post taggers$/ })).toHaveLength(10);
    expect(mocks.avatars).toHaveBeenCalledWith(
      Array.from({ length: 10 }, (_, index) => [`tagger${index}a`, `tagger${index}b`, `tagger${index}c`]).flat(),
    );
  }, 15_000);

  it.each(['arena', 'list', 'graph'])('honors the requested %s layout on mobile', async (view) => {
    const previousUrl = window.location.href;
    const previousState = window.history.state;
    window.history.replaceState(null, '', `/arena?content=people&view=${view}`);
    mocks.isMobile.mockReturnValue(true);
    mocks.people.mockReturnValue({
      users: Array.from({ length: 5 }, (_, index) => ({
        id: `person-${index}`,
        name: `Person ${index}`,
        avatarUrl: null,
        image: null,
        bio: '',
        status: null,
      })),
      loading: false,
      error: null,
      retry: vi.fn(),
    });
    try {
      render(<Arena />);
      if (view === 'graph') {
        expect(await screen.findByText('People graph')).toBeInTheDocument();
        expect(screen.queryByRole('list', { name: 'People standings' })).not.toBeInTheDocument();
      } else {
        const standings = screen.getByRole('list', { name: 'People standings' });
        expect(within(standings).queryAllByTestId('card')).toHaveLength(0);
        expect(standings.children).toHaveLength(3);
      }
      expect(screen.queryByRole('button', { name: /^Layout:/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('group', { name: 'Arena filters' })).not.toBeInTheDocument();
    } finally {
      window.history.replaceState(previousState, '', previousUrl);
    }
  });

  it('opens the mobile sidebar from Configure Arena below the standings', async () => {
    mocks.isMobile.mockReturnValue(true);
    const onOpenChange = vi.fn();
    render(<Arena onMobileFiltersOpenChange={onOpenChange} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Configure Arena' }));
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });

  it('summarizes the selected mobile filters without reach and follows dropdown changes', async () => {
    window.history.replaceState(null, '', '/arena?tag=pubky');
    mocks.isMobile.mockReturnValue(true);
    const user = userEvent.setup();
    render(<Arena mobileFiltersOpen />);
    expect(screen.getByText('Popular pubky content this month')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Content: Content' }));
    await user.click(screen.getByRole('menuitem', { name: 'Posts' }));
    expect(screen.getByText('Popular pubky posts this month')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Timeframe: This month' }));
    await user.click(screen.getByRole('menuitem', { name: 'This week' }));
    await user.click(screen.getByRole('button', { name: 'Ranking: Popular' }));
    await user.click(screen.getByRole('menuitem', { name: 'Discussed' }));
    expect(screen.getByText('Discussed pubky posts this week')).toBeInTheDocument();
    chooseAll();
    expect(screen.getByText('Discussed all posts this week')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Content: Posts' }));
    await user.click(screen.getByRole('menuitem', { name: 'Tags' }));
    expect(screen.getByText('Popular tags this week')).toBeInTheDocument();
  });

  it('configures mobile filters in the shared drawer and closes via the backdrop', async () => {
    mocks.isMobile.mockReturnValue(true);
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    const { container, rerender } = render(<Arena mobileFiltersOpen onMobileFiltersOpenChange={onOpenChange} />);
    const results = container.querySelector('[data-arena-results]');
    expect(results).toHaveAttribute('inert');
    const drawer = screen.getByRole('region', { name: 'Arena configuration' });
    expect(within(drawer).getByRole('button', { name: 'Ranking: Popular' })).toBeInTheDocument();
    expect(within(drawer).getByRole('button', { name: 'Choose tag' })).toBeInTheDocument();
    expect(within(drawer).getByRole('button', { name: 'Reach: Everyone' })).toBeInTheDocument();
    expect(within(drawer).getByRole('button', { name: 'Timeframe: This month' })).toBeInTheDocument();
    await user.click(within(drawer).getByRole('button', { name: 'Content: Content' }));
    await user.click(screen.getByRole('menuitem', { name: 'People' }));
    expect(within(drawer).getByRole('button', { name: 'Content: People' })).toBeInTheDocument();
    await chooseView('Graph');
    expect(within(drawer).queryByRole('button', { name: /^Layout:/ })).not.toBeInTheDocument();
    expect(window.location.search).toContain('view=graph');
    expect(results).toHaveAttribute('inert');
    await user.click(document.querySelector('.fixed.inset-0 > .absolute.inset-0')!);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    rerender(<Arena mobileFiltersOpen={false} onMobileFiltersOpenChange={onOpenChange} />);
    expect(results).not.toHaveAttribute('inert');
  });

  it('shows top tags in Arena and Graph without loading posts', async () => {
    const user = userEvent.setup();
    mocks.hotTags.mockReturnValue({
      ...mocks.hotTags(),
      rawTags: Array.from({ length: 12 }, (_, index) => ({
        label: `topic${index}`,
        tagged_count: 30 - index,
        taggers_count: 0,
        taggers_id: [],
      })),
    });
    render(<Arena />);
    await user.click(screen.getByRole('button', { name: 'Content: Content' }));
    await user.click(screen.getByRole('menuitem', { name: 'Tags' }));
    mocks.stream.mockClear();

    await chooseView('Arena');
    expect(screen.getByRole('list', { name: 'Tag standings' }).children).toHaveLength(10);
    await chooseView('Graph');
    expect(await screen.findByTestId('tags-graph')).toHaveTextContent('topic0');
    expect(mocks.stream).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'topic0' }));
    expect(screen.getByRole('button', { name: 'Choose tag' })).toHaveTextContent('topic0');
    expect(screen.queryByRole('button', { name: /^Layout:/ })).not.toBeInTheDocument();
    expect(mocks.stream).toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  }, 15_000);

  it.each([
    { view: 'arena', mobile: false },
    { view: 'arena', mobile: true },
    { view: 'graph', mobile: false },
    { view: 'graph', mobile: true },
  ])('keeps $view when drilling from tags into content (mobile=$mobile)', async ({ view, mobile }) => {
    const previousUrl = window.location.href;
    const previousState = window.history.state;
    window.history.replaceState(null, '', `/arena?view=${view}&content=arena-tags&tag=pubky`);
    mocks.isMobile.mockReturnValue(mobile);
    setMutedPost({ author: 'visible', id: 'visible:post', preview: 'Topic contender' });
    const user = userEvent.setup();
    try {
      render(<Arena />);
      const tag =
        view === 'graph'
          ? await screen.findByRole('button', { name: 'pubky' })
          : screen.getByRole('button', { name: 'pubky tag (10 posts)' });
      await user.click(tag);

      const params = new URLSearchParams(window.location.search);
      expect(params.get('view')).toBe(view);
      expect(params.get('content')).toBe('all');
      expect(params.get('tag')).toBe('pubky');
      expect(mocks.stream).toHaveBeenLastCalledWith(expect.objectContaining({ streamId: 'timeline:all:all:pubky' }));
      if (view === 'graph') {
        expect(await screen.findByTestId('graph-projection')).toHaveTextContent('Topic contender');
      } else {
        const standings = screen.getByRole('list', { name: 'Idea standings' });
        expect(within(standings).getAllByTestId('card')).toHaveLength(1);
        expect(standings).toHaveTextContent('Topic contender');
      }
    } finally {
      window.history.replaceState(previousState, '', previousUrl);
    }
  });

  it.each(['Arena'])(
    'keeps %s visible and paused behind the post dialog',
    async (layout) => {
      const user = userEvent.setup();
      setMutedPost({ author: 'first', id: 'first:post', preview: 'First idea' });
      const { container } = render(<Arena />);
      await chooseView(layout);
      const card = screen.getByRole('button', { name: /Rank 1,.*First idea/ });
      expect(card).toHaveAttribute('aria-haspopup', 'dialog');
      expect(screen.queryByRole('button', { name: 'Open full post' })).not.toBeInTheDocument();
      await user.click(card);
      expect(screen.getByRole('dialog', { name: 'Original Post' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Original Post' })).toBeVisible();
      expect(container.querySelector('[data-arena-paused][inert]')).not.toBeNull();
      expect(card).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Close' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(container.querySelector('[data-arena-paused][inert]')).toBeNull();
      expect(card).not.toHaveAttribute('aria-pressed');
      expect(card).toHaveFocus();
    },
    15000,
  );

  it.each([
    [null, 'Original Post'],
    ['ancestor:post', 'Reply'],
  ])('labels the displayed parent with %s as %s when opening a reply', async (replyTo, title) => {
    setMutedPost({ author: 'parent', id: 'parent:post', replyTo });
    const parent = mocks.ideas().ideas[0];
    mocks.ideas.mockReturnValue({
      ideas: [parent, { ...parent, author: 'child', id: 'child:post', replyTo: parent.id, tags: 5 }],
      error: null,
    });
    const user = userEvent.setup();
    render(<Arena />);
    await user.click(screen.getByRole('button', { name: /Rank 1,/ }));
    expect(screen.getByRole('dialog', { name: title })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: title })).toBeVisible();
  });

  it('keeps the selected contender and filters when switching between Graph and Arena', async () => {
    window.history.replaceState(null, '', '/arena?tag=pubky');
    const user = userEvent.setup();
    setMutedPost({ author: 'first', id: 'first:post', preview: 'First idea', tags: 5 });
    const first = mocks.ideas().ideas[0];
    mocks.ideas.mockReturnValue({
      ideas: [first, { ...first, author: 'second', id: 'second:post', preview: 'Second idea', tags: 1 }],
      error: null,
    });
    render(<Arena />);
    await chooseView('Graph');
    const graph = await screen.findByTestId('graph-projection');
    await user.click(within(graph).getByRole('button', { name: 'Second idea' }));
    expect(graph).toHaveAttribute('data-selected', 'second:post');
    expect(screen.queryByRole('dialog', { name: 'Original Post' })).not.toBeInTheDocument();
    await chooseView('Arena');
    expect(screen.getByRole('button', { name: 'Choose tag' })).toHaveTextContent('pubky');
    expect(screen.getByRole('button', { name: /Rank 2,.*Second idea/ })).not.toHaveAttribute('aria-pressed');
    expect(screen.getByRole('button', { name: 'Ranking: Popular' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Timeframe: This month' })).toBeInTheDocument();
    await chooseView('Graph');
    expect(await screen.findByTestId('graph-projection')).toHaveAttribute('data-selected', 'second:post');
    expect(screen.getByRole('button', { name: 'Choose tag' })).toHaveTextContent('pubky');
  });

  it.each(['Active', 'Posted'])(
    'automatically switches to people for %s and restores a valid post ranking',
    async (ranking) => {
      const user = userEvent.setup();
      render(<Arena />);
      await user.click(screen.getByRole('button', { name: 'Ranking: Popular' }));
      await user.click(screen.getByRole('menuitem', { name: ranking }));
      expect(screen.getByRole('button', { name: 'Content: People' })).toBeInTheDocument();
      expect(mocks.people).toHaveBeenLastCalledWith(
        expect.objectContaining({ metric: ranking === 'Active' ? 'active' : 'posts', topic: null }),
      );
      await user.click(screen.getByRole('button', { name: 'Content: People' }));
      await user.click(screen.getByRole('menuitem', { name: 'Posts' }));
      expect(screen.getByRole('button', { name: 'Ranking: Popular' })).toBeInTheDocument();
      expect(screen.queryByRole('list', { name: 'People standings' })).not.toBeInTheDocument();
    },
  );

  it('puts Tags first, nests smaller content types, and preserves the people followers ranking', async () => {
    const user = userEvent.setup();
    render(<Arena />);
    await user.click(screen.getByRole('button', { name: 'Content: Content' }));
    expect(
      screen
        .getAllByRole('menuitem')
        .slice(0, 3)
        .map((item) => item.textContent),
    ).toEqual(['Tags', 'People', 'Content']);
    expect(screen.getByRole('menuitem', { name: 'Content' })).toHaveAttribute('aria-current', 'true');
    expect(screen.queryByRole('separator')).not.toBeInTheDocument();
    for (const type of ['Posts', 'Articles', 'Collections', 'Images', 'Videos', 'Links', 'Files']) {
      const item = screen.getByRole('menuitem', { name: type });
      expect(item).toHaveClass('pl-6', 'text-sm');
      expect(item.querySelector('svg')).toHaveClass('size-3.5');
    }
    expect(screen.getByRole('menuitem', { name: 'Content' }).querySelector('svg')).toHaveClass('size-4');
    await user.click(screen.getByRole('menuitem', { name: 'People' }));
    expect(mocks.people).toHaveBeenLastCalledWith(expect.objectContaining({ metric: 'popular' }));
    await user.click(screen.getByRole('button', { name: 'Ranking: Popular' }));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Popular',
      'Undiscovered',
      'Active',
      'Discussed',
      'Tagged',
      'Posted',
      'Reposted',
      'Recent',
    ]);
  });

  it.each([
    ['Reposted', 'Content'],
    ['Recent', 'People'],
    ['Undiscovered', 'People'],
  ])('keeps every option visible and uses %s with %s', async (ranking, content) => {
    const user = userEvent.setup();
    render(<Arena />);
    await user.click(screen.getByRole('button', { name: 'Content: Content' }));
    await user.click(screen.getByRole('menuitem', { name: 'People' }));
    await user.click(screen.getByRole('button', { name: 'Ranking: Popular' }));
    expect(screen.getAllByRole('menuitem')).toHaveLength(8);
    await user.click(screen.getByRole('menuitem', { name: ranking }));
    expect(screen.getByRole('button', { name: `Content: ${content}` })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `Ranking: ${ranking}` })).toBeInTheDocument();
  });

  it('keeps Discussed in People mode and displays the authored reply count', async () => {
    mocks.people.mockReturnValue({
      users: [
        {
          id: 'person',
          name: 'Person',
          avatarUrl: null,
          image: null,
          bio: '',
          status: null,
          counts: { tags: 4, posts: 12, replies: 8, followers: 23, following: 0 },
        },
      ],
      loading: false,
      error: null,
      retry: vi.fn(),
    });
    const user = userEvent.setup();
    render(<Arena />);
    await user.click(screen.getByRole('button', { name: 'Ranking: Popular' }));
    await user.click(screen.getByRole('menuitem', { name: 'Discussed' }));
    await user.click(screen.getByRole('button', { name: 'Content: Content' }));
    await user.click(screen.getByRole('menuitem', { name: 'People' }));
    expect(screen.getByRole('button', { name: 'Ranking: Discussed' })).toBeInTheDocument();
    expect(mocks.people).toHaveBeenLastCalledWith(expect.objectContaining({ metric: 'replies' }));
    expect(
      within(screen.getByRole('list', { name: 'People standings' })).getByLabelText('8 replies'),
    ).toBeInTheDocument();
  });

  it.each(['arena', 'graph'])('restores Undiscovered People in %s with shared rankings and filters', async (view) => {
    window.history.replaceState(
      null,
      '',
      `/arena?content=people&ranking=gems&timeframe=this_month&reach=all&tag=&view=${view}`,
    );
    mocks.undiscoveredPeople.mockReturnValue({
      users: [
        {
          id: 'river',
          name: 'River',
          bio: '',
          image: null,
          avatarUrl: null,
          status: null,
          counts: { posts: 99, tags: 99, followers: 9, following: 0 },
          discovery: { posts: 3, score: 11 },
        },
      ],
      loading: false,
      error: null,
      retry: vi.fn(),
    });
    render(<Arena />);
    expect(screen.getByRole('button', { name: 'Ranking: Undiscovered' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Content: People' })).toBeInTheDocument();
    expect(mocks.undiscoveredPeople).toHaveBeenLastCalledWith(
      expect.objectContaining({ timeframe: TIMEFRAME.THIS_MONTH, reach: REACH.ALL, topic: null }),
    );
    expect(mocks.people).not.toHaveBeenCalled();
    if (view === 'graph') expect(await screen.findByText('People graph')).toBeInTheDocument();
    else {
      const standings = screen.getByRole('list', { name: 'People standings' });
      expect(within(standings).queryByLabelText(/popularity points/)).not.toBeInTheDocument();
      expect(within(standings).getByLabelText('99 tags')).toBeInTheDocument();
      expect(within(standings).getByLabelText('99 posts')).toBeInTheDocument();
      expect(within(standings).getByLabelText('9 followers')).toBeInTheDocument();
    }
  });

  it('selects a person and updates their post conversation while preserving avatar stats', async () => {
    mocks.people.mockReturnValue({
      users: [
        {
          id: 'person',
          name: 'Person',
          avatarUrl: null,
          image: null,
          bio: '',
          status: null,
          counts: { tags: 4, posts: 12, followers: 23, following: 0 },
        },
        { id: 'second', name: 'Second person', avatarUrl: null, image: null, bio: '', status: null },
      ],
      loading: false,
      error: null,
      retry: vi.fn(),
    });
    const user = userEvent.setup();
    render(<Arena />);
    await user.click(screen.getByRole('button', { name: 'Ranking: Popular' }));
    await user.click(screen.getByRole('menuitem', { name: 'Active' }));
    const floor = screen.getByRole('list', { name: 'People standings' });
    const first = within(floor).getByRole('button', { name: 'Rank 1, Person. Show most popular post' });
    expect(first).toHaveAttribute('aria-pressed', 'true');
    expect(mocks.personPost).not.toHaveBeenCalled();
    for (const label of ['4 tags', '12 posts', '23 followers'])
      expect(within(floor).getByLabelText(label)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Open most popular post by Second person' }));
    expect(first).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('dialog', { name: 'Popular post by Second person' })).toBeInTheDocument();
    expect(mocks.personPost).toHaveBeenLastCalledWith(
      'second',
      expect.objectContaining({ timeframe: TIMEFRAME.THIS_MONTH }),
    );
  });

  it('explains a muted-only result and allows a reversible temporary reveal', () => {
    setMutedPost();
    render(<Arena />);
    expect(screen.getByText('Posts are hidden by your mute settings.')).toBeInTheDocument();
    expect(screen.queryByText('No posts found for this tag.')).not.toBeInTheDocument();
    expect(screen.queryByText('A hidden idea')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show Muted' }));
    expect(screen.getByText('A hidden idea')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Hide muted' }));
    expect(screen.queryByText('A hidden idea')).not.toBeInTheDocument();
    expect(screen.getByText('Posts are hidden by your mute settings.')).toBeInTheDocument();
  });

  it('ranks visible contenders from first place when muted posts have higher scores', () => {
    setMutedPost({ tags: 99 });
    const hidden = mocks.ideas().ideas[0];
    mocks.ideas.mockReturnValue({
      ideas: [hidden, { ...hidden, id: 'visible:post', author: 'visible', preview: 'Visible idea', tags: 1 }],
      error: null,
    });
    render(<Arena />);
    expect(screen.getByRole('button', { name: /Rank 1,.*Visible idea/ })).toBeInTheDocument();
    expect(screen.queryByText('A hidden idea')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show Muted' })).not.toBeInTheDocument();
  });

  it('does not blame muting when muted posts fall outside the timeframe', () => {
    setMutedPost({ indexedAt: Date.UTC(2000, 0, 1) });
    render(<Arena />);
    expect(screen.getByText('No posts found for these filters.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show Muted' })).not.toBeInTheDocument();
  });

  it('waits for cached posts instead of flashing an empty state', () => {
    mocks.ideas.mockReturnValue({ ideas: [], error: null, loading: true });
    render(<Arena />);
    expect(screen.getByRole('status', { name: 'Loading Arena' })).toBeInTheDocument();
    expect(screen.queryByText('No posts found for this tag.')).not.toBeInTheDocument();
  });

  it('keeps early contenders mounted while later pages refine the ranking', () => {
    setMutedPost({ author: 'visible', id: 'visible:post', preview: 'Stable contender' });
    const loadMore = vi.fn();
    mocks.stream.mockReturnValue({ ...mocks.stream(), postIds: ['visible:post'], hasMore: true, loadMore });
    const { rerender } = render(<Arena />);
    expect(loadMore).toHaveBeenCalledOnce();
    const standings = screen.getByRole('list', { name: 'Idea standings' });
    expect(standings).toHaveTextContent('Stable contender');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    mocks.stream.mockReturnValue({ ...mocks.stream(), loadingMore: true });
    mocks.ideas.mockReturnValue({ ...mocks.ideas(), loading: true });
    rerender(<Arena />);
    expect(screen.getByRole('list', { name: 'Idea standings' })).toBe(standings);
    expect(standings).toHaveTextContent('Stable contender');
    expect(screen.queryByRole('status', { name: 'Loading Arena' })).not.toBeInTheDocument();

    const laterLeader = {
      ...mocks.ideas().ideas[0],
      id: 'later:post',
      author: 'later',
      preview: 'Later leader',
      tags: 99,
    };
    mocks.stream.mockReturnValue({
      ...mocks.stream(),
      postIds: ['visible:post', laterLeader.id],
      loadingMore: false,
      hasMore: false,
    });
    mocks.ideas.mockReturnValue({ ...mocks.ideas(), ideas: [...mocks.ideas().ideas, laterLeader], loading: false });
    rerender(<Arena />);
    expect(screen.getByRole('list', { name: 'Idea standings' })).toBe(standings);
    expect(standings).toHaveTextContent('Stable contender');
    expect(within(standings).getByRole('button', { name: /Rank 1,.*Later leader/ })).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Loading Arena' })).not.toBeInTheDocument();
    rerender(<Arena />);
    expect(screen.getByRole('list', { name: 'Idea standings' })).toBe(standings);
  });

  it('retains loaded contenders if a background page fails and offers retry', () => {
    setMutedPost({ author: 'visible', id: 'visible:post', preview: 'Loaded contender' });
    const refresh = vi.fn();
    mocks.stream.mockReturnValue({ ...mocks.stream(), postIds: ['visible:post'], error: 'Network failed', refresh });
    render(<Arena />);
    expect(screen.getByRole('list', { name: 'Idea standings' })).toHaveTextContent('Loaded contender');
    expect(screen.getByRole('alert')).toHaveTextContent('Could not finish updating the ranking.');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('continues loading image candidates across nonmatching pages until the timeframe boundary', async () => {
    useAuthStore.setState({ currentUserPubky: 'viewer', session: mockSession(), restoreStatus: 'ready' });
    useHotStore.setState({ reach: REACH.FRIENDS, hasUserSetReach: true });
    setMutedPost({ id: 'friend:text', author: 'friend', preview: 'Text post' });
    const textPost = mocks.ideas().ideas[0];
    const loadMore = vi.fn();
    mocks.stream.mockReturnValue({ ...mocks.stream(), postIds: [textPost.id], hasMore: true, loadMore });
    const user = userEvent.setup();
    const { rerender } = render(<Arena />);
    await user.click(screen.getByRole('button', { name: 'Content: Content' }));
    await user.click(screen.getByRole('menuitem', { name: 'Images' }));
    loadMore.mockClear();

    const nextText = { ...textPost, id: 'another:text' };
    mocks.stream.mockReturnValue({ ...mocks.stream(), postIds: [textPost.id, nextText.id] });
    mocks.ideas.mockReturnValue({ ideas: [textPost, nextText], error: null, loading: false });
    rerender(<Arena />);
    expect(loadMore).toHaveBeenCalledOnce();
    expect(screen.queryByText('No posts found for this tag.')).not.toBeInTheDocument();

    mocks.stream.mockReturnValue({ ...mocks.stream(), loadingMore: true });
    rerender(<Arena />);
    loadMore.mockClear();
    const image = { ...textPost, id: 'other:image', kind: 'image', preview: 'Image from another friend' };
    mocks.stream.mockReturnValue({
      ...mocks.stream(),
      loadingMore: false,
      postIds: [textPost.id, nextText.id, image.id],
    });
    mocks.ideas.mockReturnValue({ ideas: [textPost, nextText, image], error: null, loading: false });
    rerender(<Arena />);
    expect(loadMore).toHaveBeenCalledOnce();

    loadMore.mockClear();
    const old = { ...textPost, id: 'friend:old', indexedAt: Date.now() - 31 * 24 * 60 * 60 * 1000 };
    mocks.stream.mockReturnValue({ ...mocks.stream(), postIds: [textPost.id, nextText.id, image.id, old.id] });
    mocks.ideas.mockReturnValue({ ideas: [textPost, nextText, image, old], error: null, loading: false });
    rerender(<Arena />);
    expect(loadMore).not.toHaveBeenCalled();
    expect(screen.getByRole('list', { name: 'Idea standings' })).toHaveTextContent('Image from another friend');
  });

  it.each([TIMEFRAME.THIS_MONTH, TIMEFRAME.ALL_TIME])('scans past deleted-only pages in %s', (timeframe) => {
    useHotStore.setState({ timeframe });
    const loadMore = vi.fn();
    mocks.stream.mockReturnValue({ ...mocks.stream(), postIds: ['deleted:post'], hasMore: true, loadMore });
    mocks.ideas.mockReturnValue({ ideas: [], error: null, loading: false });
    render(<Arena />);
    expect(loadMore).toHaveBeenCalledOnce();
    expect(screen.queryByText('No posts found for this tag.')).not.toBeInTheDocument();
  });

  it('resets the temporary reveal after a topic change and when Reset is clicked', () => {
    window.history.replaceState(null, '', '/arena?tag=pubky');
    setMutedPost();
    render(<Arena />);
    fireEvent.click(screen.getByRole('button', { name: 'Show Muted' }));
    chooseAll();
    expect(screen.queryByText('A hidden idea')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show Muted' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(screen.queryByText('A hidden idea')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show Muted' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(screen.queryByText('A hidden idea')).not.toBeInTheDocument();
  });

  it('shows only the selected tag in the Arena and fetches its three visible taggers', () => {
    window.history.replaceState(null, '', '/arena?tag=topic0');
    const rawTags = Array.from({ length: 10 }, (_, index) => ({
      label: `topic${index}`,
      tagged_count: 662,
      taggers_count: 11,
      taggers_id: [
        'shared',
        'shared',
        `tagger${index}a`,
        `tagger${index}b`,
        `tagger${index}c`,
        `tagger${index}d`,
        `overflow${index}`,
      ],
    }));
    mocks.hotTags.mockReturnValue({ ...mocks.hotTags(), rawTags });
    render(<Arena />);

    const selectedTag = screen.getByRole('group', { name: 'Selected tag' });
    const stack = within(selectedTag).getByTestId('arena-topic-taggers-topic0');
    expect(stack.children).toHaveLength(3);
    expect(stack).not.toHaveTextContent('+');
    expect(within(selectedTag).getByRole('button', { name: 'topic0 tag (662 posts)' })).not.toContainElement(stack);
    for (const tag of rawTags.slice(1)) {
      expect(screen.queryByTestId(`arena-topic-taggers-${tag.label}`)).not.toBeInTheDocument();
      expect(within(selectedTag).queryByText(tag.label)).not.toBeInTheDocument();
    }
    expect(mocks.avatars).toHaveBeenLastCalledWith(['shared', 'tagger0a', 'tagger0b']);
    expect(screen.queryByText('+659')).not.toBeInTheDocument();
  });

  it('excludes muted taggers and hides empty stacks', () => {
    window.history.replaceState(null, '', '/arena?tag=pubky');
    mocks.isMuted.mockImplementation((id) => id === 'muted');
    mocks.hotTags.mockReturnValue({
      ...mocks.hotTags(),
      rawTags: [
        {
          label: 'pubky',
          tagged_count: 20,
          taggers_count: 5,
          taggers_id: ['muted', 'one', 'one', 'two', 'three', 'four'],
        },
      ],
    });
    const { rerender } = render(<Arena />);
    expect(mocks.avatars).toHaveBeenLastCalledWith(['one', 'two', 'three']);
    expect(screen.getByTestId('arena-topic-taggers-pubky').children).toHaveLength(3);

    mocks.isMuted.mockReturnValue(true);
    rerender(<Arena />);
    expect(screen.queryByTestId('arena-topic-taggers-pubky')).not.toBeInTheDocument();
    expect(mocks.avatars).toHaveBeenLastCalledWith([]);
  });

  it('does not expose the capped Nexus total and fills visible slots after muting', () => {
    window.history.replaceState(null, '', '/arena?tag=pubky');
    mocks.hotTags.mockReturnValue({
      ...mocks.hotTags(),
      rawTags: [
        {
          label: 'pubky',
          tagged_count: 662,
          taggers_count: 20,
          taggers_id: Array.from({ length: 20 }, (_, i) => `tagger${i}`),
        },
      ],
    });
    const { rerender } = render(<Arena />);
    expect(screen.getByTestId('arena-topic-taggers-pubky').children).toHaveLength(3);
    expect(screen.getByTestId('arena-topic-taggers-pubky')).not.toHaveTextContent('+');
    expect(mocks.avatars).toHaveBeenLastCalledWith(['tagger0', 'tagger1', 'tagger2']);

    mocks.isMuted.mockImplementation((id) => id === 'tagger0');
    rerender(<Arena />);
    expect(screen.getByTestId('arena-topic-taggers-pubky').children).toHaveLength(3);
    expect(mocks.avatars).toHaveBeenLastCalledWith(['tagger1', 'tagger2', 'tagger3']);
  });

  it('updates the stack with topic data and shows no overflow for a single tagger', () => {
    window.history.replaceState(null, '', '/arena?tag=pubky');
    mocks.hotTags.mockReturnValue({
      ...mocks.hotTags(),
      rawTags: [{ label: 'pubky', tagged_count: 20, taggers_count: 1, taggers_id: ['one'] }],
    });
    const { rerender } = render(<Arena />);
    expect(screen.getByRole('group', { name: 'pubky topic taggers' })).toBeInTheDocument();
    expect(screen.getByTestId('arena-topic-taggers-pubky').children).toHaveLength(1);

    mocks.hotTags.mockReturnValue({
      ...mocks.hotTags(),
      rawTags: [{ label: 'pubky', tagged_count: 3, taggers_count: 2, taggers_id: ['two', 'three'] }],
    });
    rerender(<Arena />);
    expect(screen.getByTestId('arena-topic-taggers-pubky').children).toHaveLength(2);
    expect(mocks.avatars).toHaveBeenLastCalledWith(['two', 'three']);
  });

  it('keeps avatar loading limited to the arena view', async () => {
    window.history.replaceState(null, '', '/arena?tag=pubky');
    mocks.hotTags.mockReturnValue({
      ...mocks.hotTags(),
      rawTags: [{ label: 'pubky', tagged_count: 20, taggers_count: 1, taggers_id: ['one'] }],
    });
    render(<Arena />);
    expect(screen.getByTestId('arena-topic-taggers-pubky')).toBeInTheDocument();
    await chooseView('Graph');
    expect(screen.queryByTestId('arena-topic-taggers-pubky')).not.toBeInTheDocument();
    expect(mocks.avatars).toHaveBeenLastCalledWith([]);
  });

  it('switches from an explicitly selected tag to an unfiltered stream and back through the same picker', () => {
    window.history.replaceState(null, '', '/arena?tag=pubky');
    render(<Arena />);
    expect(mocks.stream).toHaveBeenLastCalledWith({
      streamId: 'timeline:all:all:pubky',
      limit: 50,
      initialLimit: 10,
      includeMuted: true,
    });
    chooseAll();
    expect(mocks.stream).toHaveBeenLastCalledWith({
      streamId: 'timeline:all:all',
      limit: 50,
      initialLimit: 10,
      includeMuted: true,
    });
    expect(screen.getByRole('button', { name: 'Choose tag' })).toHaveTextContent('All');
    expect(screen.getByText('No posts found for these filters.')).toBeInTheDocument();
    expect(screen.getByTestId('arena-tag-connectors')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Popular content tag' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Choose tag' }));
    fireEvent.click(
      within(screen.getByRole('list', { name: 'Top tags 1' })).getByRole('button', { name: 'pubky tag (10 posts)' }),
    );
    expect(mocks.stream).toHaveBeenLastCalledWith({
      streamId: 'timeline:all:all:pubky',
      limit: 50,
      initialLimit: 10,
      includeMuted: true,
    });
  });

  it.each(['loading', 'error', 'empty'])('loads All independently of %s trending tags', (state) => {
    mocks.hotTags.mockReturnValue({
      tags: [],
      rawTags: [],
      isLoading: state === 'loading',
      error: state === 'error' ? 'Unavailable' : null,
      refetch: vi.fn(),
    });
    render(<Arena />);
    expect(mocks.stream).toHaveBeenLastCalledWith({
      streamId: 'timeline:all:all',
      limit: 50,
      initialLimit: 10,
      includeMuted: true,
    });
    expect(screen.getByText('No posts found for these filters.')).toBeInTheDocument();
  });

  it('retains All across content, timeframe, reach changes, and Reset', async () => {
    const user = userEvent.setup();
    useAuthStore.setState({ currentUserPubky: 'viewer', session: mockSession(), restoreStatus: 'ready' });
    useHotStore.setState({ reach: REACH.ALL, hasUserSetReach: true });
    render(<Arena />);
    chooseAll();
    await user.click(screen.getByRole('button', { name: 'Content: Content' }));
    await user.click(screen.getByRole('menuitem', { name: 'Posts' }));
    expect(screen.getByRole('button', { name: 'Choose tag' })).toHaveTextContent('All');
    await user.click(screen.getByRole('button', { name: 'Timeframe: This month' }));
    await user.click(screen.getByRole('menuitem', { name: 'All time' }));
    expect(mocks.stream).toHaveBeenLastCalledWith({
      streamId: 'total_engagement:all:all',
      limit: 24,
      initialLimit: 10,
      includeMuted: true,
    });
    await user.click(screen.getByRole('button', { name: 'Reach: Everyone' }));
    await user.click(screen.getByRole('radio', { name: 'My network' }));
    expect(mocks.stream).toHaveBeenLastCalledWith({
      streamId: 'total_engagement:wot:all',
      limit: 24,
      initialLimit: 10,
      includeMuted: true,
    });
    expect(screen.getByRole('button', { name: 'Choose tag' })).toHaveTextContent('All');
    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(screen.getByRole('button', { name: 'Choose tag' })).toHaveTextContent('All tags');
    expect(mocks.stream).toHaveBeenLastCalledWith({
      streamId: 'timeline:friends:all',
      limit: 50,
      initialLimit: 10,
      includeMuted: true,
    });
  });

  it.each([false, true])(
    'preserves the selected tag when friends have a different top tag (mobile=%s)',
    async (isMobile) => {
      window.history.replaceState(null, '', '/arena?tag=pubky');
      mocks.isMobile.mockReturnValue(isMobile);
      useAuthStore.setState({ currentUserPubky: 'viewer', session: mockSession(), restoreStatus: 'ready' });
      useHotStore.setState({ reach: REACH.ALL, hasUserSetReach: true });
      mocks.hotTags.mockImplementation(() => {
        const label = useHotStore.getState().reach === REACH.FRIENDS ? 'ai' : 'pubky';
        return {
          tags: [{ name: label, count: 10 }],
          rawTags: [{ label, tagged_count: 10, taggers_count: 1, taggers_id: [] }],
          isLoading: false,
          error: null,
          refetch: vi.fn(),
        };
      });
      const user = userEvent.setup();
      render(<Arena mobileFiltersOpen={isMobile} />);
      expect(mocks.stream).toHaveBeenLastCalledWith(expect.objectContaining({ streamId: 'timeline:all:all:pubky' }));
      await user.click(screen.getByRole('button', { name: 'Reach: Everyone' }));
      await user.click(screen.getByRole('radio', { name: 'Friends' }));
      expect(screen.getByRole('button', { name: 'Reach: Friends' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Choose tag' })).toHaveTextContent('pubky');
      expect(mocks.stream).toHaveBeenLastCalledWith(
        expect.objectContaining({ streamId: 'timeline:friends:all:pubky' }),
      );
    },
  );

  it('defaults signed-in Arena to Friends without waiting for profile stats', () => {
    useAuthStore.setState({ currentUserPubky: 'viewer', session: mockSession(), restoreStatus: 'ready' });
    useHotStore.setState({ reach: REACH.NETWORK, hasUserSetReach: false });
    mocks.profileStats.mockReturnValue({ stats: { followers: 0, following: 0 }, isLoading: true });

    render(<Arena />);

    expect(screen.getByRole('button', { name: 'Reach: Friends' })).toBeInTheDocument();
    expect(mocks.stream).toHaveBeenLastCalledWith(expect.objectContaining({ streamId: 'timeline:friends:all' }));
  });

  it('defaults signed-out Arena to Everyone even with Network saved', () => {
    useHotStore.setState({ reach: REACH.NETWORK, hasUserSetReach: true });
    render(<Arena />);
    expect(screen.getByRole('button', { name: 'Reach: Everyone' })).toBeInTheDocument();
    expect(mocks.stream).toHaveBeenLastCalledWith(expect.objectContaining({ streamId: 'timeline:all:all' }));
  });

  it('resets signed-in Arena to Friends after selecting Network', async () => {
    useAuthStore.setState({ currentUserPubky: 'viewer', session: mockSession(), restoreStatus: 'ready' });
    useHotStore.setState({ reach: REACH.NETWORK, hasUserSetReach: true });
    const user = userEvent.setup();
    render(<Arena />);
    expect(screen.getByRole('button', { name: 'Reach: My network' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(screen.getByRole('button', { name: 'Reach: Friends' })).toBeInTheDocument();
    expect(useHotStore.getState().hasUserSetReach).toBe(false);
  });

  it('honors an explicit Network link for signed-in viewers', () => {
    useAuthStore.setState({ currentUserPubky: 'viewer', session: mockSession(), restoreStatus: 'ready' });
    const previousUrl = window.location.href;
    const previousState = window.history.state;
    window.history.replaceState({}, '', '/arena?reach=network&tag=pubky');
    try {
      render(<Arena />);
      expect(screen.getByRole('button', { name: 'Reach: My network' })).toBeInTheDocument();
      expect(mocks.stream).toHaveBeenLastCalledWith(expect.objectContaining({ streamId: 'timeline:wot:all:pubky' }));
    } finally {
      window.history.replaceState(previousState, '', previousUrl);
    }
  });

  it('offers everyone when the selected reach has no topics', async () => {
    window.history.replaceState(null, '', '/arena?content=arena-tags');
    const user = userEvent.setup();
    useAuthStore.setState({ currentUserPubky: 'viewer', session: mockSession(), restoreStatus: 'ready' });
    useHotStore.setState({ reach: REACH.NETWORK, hasUserSetReach: true });
    mocks.hotTags.mockReturnValue({ tags: [], rawTags: [], isLoading: false, error: null, refetch: vi.fn() });

    render(<Arena />);

    expect(screen.getByText('No topics found for these filters.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try Everyone' }));
    expect(screen.getByRole('button', { name: 'Reach: Everyone' })).toBeInTheDocument();
  });

  it.each(['arena', 'graph'])('recovers empty %s results one filter at a time', (view) => {
    useAuthStore.setState({ currentUserPubky: 'viewer', session: mockSession(), restoreStatus: 'ready' });
    window.history.replaceState(
      null,
      '',
      `/arena?tab=${view}&view=${view}&ranking=replies&content=images&reach=friends&timeframe=today&tag=design`,
    );
    render(<Arena />);
    const expected = new URLSearchParams(window.location.search);
    for (const [label, key, value] of [
      ['Try Everyone', 'reach', 'all'],
      ['Expand timeframe', 'timeframe', 'this_week'],
      ['Clear topic', 'tag', ''],
    ]) {
      fireEvent.click(screen.getByRole('button', { name: label }));
      expected.set(key, value);
      expect(new URLSearchParams(window.location.search).toString()).toBe(expected.toString());
    }
    expect(useHotStore.getState()).toMatchObject({
      reach: REACH.ALL,
      timeframe: TIMEFRAME.THIS_WEEK,
      hasUserSetReach: true,
    });
  });

  it('does not offer a wider timeframe for popular people', () => {
    window.history.replaceState(null, '', '/arena?content=people&ranking=popular&tag=design');
    render(<Arena />);
    expect(screen.getByRole('button', { name: 'Clear topic' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Expand timeframe' })).not.toBeInTheDocument();
  });

  it('keeps an explicitly selected network reach for a small network', () => {
    useAuthStore.setState({ currentUserPubky: 'viewer', session: mockSession(), restoreStatus: 'ready' });
    useHotStore.setState({ reach: REACH.NETWORK, hasUserSetReach: true });
    mocks.profileStats.mockReturnValue({ stats: { followers: 1, following: 1 }, isLoading: false });

    render(<Arena />);

    expect(screen.getByRole('button', { name: 'Reach: My network' })).toBeInTheDocument();
  });
});
