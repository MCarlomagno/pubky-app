import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { useArenaPeople } from '@/hooks/useArenaPeople/useArenaPeople';
import type { useArenaSnapshot } from '@/hooks/useArenaSnapshot/useArenaSnapshot';
import type { useHotTags } from '@/hooks/useHotTags/useHotTags';
import type { ArenaIdea } from '@/libs/arena/arena';
import type { ArenaSnapshotIdea } from '@/libs/arena/dashboard';
import { REACH } from '@/stores/home/home.types';
import { TIMEFRAME } from '@/stores/hot/hot.types';
import { ArenaDashboard } from './ArenaDashboard';

const mocks = vi.hoisted(() => ({
  search: '',
  weekly: vi.fn<typeof useArenaSnapshot>(),
  people: vi.fn<typeof useArenaPeople>(),
  topics: vi.fn<typeof useHotTags>(),
  retry: vi.fn(),
  push: vi.fn(),
  toggleFollow: vi.fn(),
  isMuted: vi.fn(() => false),
  hasPost: false,
  blurred: false,
  localIdeas: [] as ArenaIdea[],
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push }),
  useSearchParams: () => new URLSearchParams(mocks.search),
}));
vi.mock('@/hooks/useFollowUser/useFollowUser', () => ({
  useFollowUser: () => ({ toggleFollow: mocks.toggleFollow, isUserLoading: () => false }),
}));
vi.mock('@/hooks/useTtlSubscription/useTtlSubscription', () => ({
  useTtlSubscription: () => ({ ref: () => {} }),
}));
vi.mock('@/hooks/useArenaGemAuthors/useArenaGemAuthors', () => ({
  useArenaGemAuthors: (ideas: ArenaIdea[]) => ({
    ideas: ideas.map((idea) => ({ ...idea, authorFollowers: 9 })),
    loading: false,
    error: false,
    retry: vi.fn(),
  }),
}));
vi.mock('@/hooks/useArenaSnapshot/useArenaSnapshot', () => ({ useArenaSnapshot: mocks.weekly }));
vi.mock('@/hooks/useArenaPeople/useArenaPeople', () => ({ useArenaPeople: mocks.people }));
vi.mock('@/hooks/useHotTags/useHotTags', () => ({ useHotTags: mocks.topics }));
vi.mock('@/hooks/useMutedUsers/useMutedUsers', () => ({ useMutedUsers: () => ({ isMuted: mocks.isMuted }) }));
vi.mock('@/hooks/useBulkUserAvatars/useBulkUserAvatars', () => ({
  useBulkUserAvatars: () => ({ usersMap: new Map() }),
}));
vi.mock('@/organisms/PostContent/PostContent', () => ({
  PostContent: ({
    postId,
    showFullContent,
    textClassName,
  }: {
    postId: string;
    showFullContent?: boolean;
    textClassName?: string;
  }) => (
    <div
      data-testid="full-post-content"
      className={textClassName}
      data-post-id={postId}
      data-full-content={showFullContent}
    />
  ),
}));
vi.mock('@/hooks/usePostDetails/usePostDetails', () => ({
  usePostDetails: () => ({ isLoading: false, postDetails: mocks.hasPost ? { is_blurred: mocks.blurred } : null }),
}));
vi.mock('@/hooks/useArenaIdeas/useArenaIdeas', () => ({
  useArenaIdeas: () => ({ ideas: mocks.localIdeas, loading: false }),
}));
vi.mock('./useArenaPostImages', () => ({
  useArenaPostImages: () =>
    new Map(mocks.localIdeas.map((idea) => [idea.id, { src: '/sensitive-test-image.jpg', alt: '' }])),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.search = '';
  mocks.hasPost = false;
  mocks.blurred = false;
  mocks.localIdeas = [];
  mocks.weekly.mockReturnValue({
    data: { generatedAt: Date.now(), ideas: [] },
    loading: false,
    error: false,
    retry: mocks.retry,
  });
  mocks.people.mockReturnValue({ users: [], loading: false, error: null, retry: mocks.retry });
  mocks.topics.mockReturnValue({ tags: [], rawTags: [], isLoading: false, error: null, refetch: vi.fn() });
});

describe('ArenaDashboard', () => {
  it('offers a shorter timeframe after all-time scan failure while preserving tag and reach', () => {
    mocks.search = 'tab=dashboard&timeframe=all_time&tag=bitcoin&reach=friends';
    mocks.weekly.mockReturnValue({ data: undefined, loading: false, error: true, retry: mocks.retry });
    render(<ArenaDashboard timeframe={TIMEFRAME.ALL_TIME} topic="bitcoin" reach={REACH.FRIENDS} />);
    const popular = within(screen.getByRole('region', { name: 'Most popular post' }));
    expect(popular.getByText('Couldn’t load rankings.')).toBeVisible();
    expect(popular.getByText('Try a shorter timeframe.')).toBeVisible();
    fireEvent.click(popular.getByRole('button', { name: 'Try This month' }));
    const [url, options] = mocks.push.mock.calls.at(-1)!;
    const params = new URL(url, 'https://arena.example').searchParams;
    expect(params.get('timeframe')).toBe('this_month');
    expect(params.get('tag')).toBe('bitcoin');
    expect(params.get('reach')).toBe('friends');
    expect(params.get('tab')).toBe('dashboard');
    expect(options).toEqual({ scroll: false });
  });
  it.each([
    ['Try Everyone', 'reach', 'all'],
    ['Expand timeframe', 'timeframe', 'this_week'],
    ['Clear topic', 'tag', ''],
  ])('recovers empty rankings with %s while preserving the other filters', (label, key, value) => {
    mocks.search = 'tab=dashboard&view=graph&ranking=replies&content=images&reach=friends&timeframe=today&tag=design';
    render(<ArenaDashboard reach={REACH.FRIENDS} timeframe={TIMEFRAME.TODAY} topic="design" />);
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Most popular post' })).getByRole('button', { name: label }),
    );
    const [url, options] = mocks.push.mock.calls[0];
    const expected = new URLSearchParams(mocks.search);
    expected.set(key, value);
    expect(Object.fromEntries(new URL(url, 'http://localhost').searchParams)).toEqual(Object.fromEntries(expected));
    expect(options).toEqual({ scroll: false });
  });

  it('only offers actions that affect each card', () => {
    render(<ArenaDashboard reach={REACH.FRIENDS} timeframe={TIMEFRAME.THIS_MONTH} topic="design" />);
    const gems = within(screen.getByRole('region', { name: 'Undiscovered gems' }));
    expect(gems.getByRole('button', { name: 'Clear topic' })).toBeInTheDocument();
    expect(gems.queryByRole('button', { name: 'Try Everyone' })).not.toBeInTheDocument();
    expect(gems.getByRole('button', { name: 'Expand timeframe' })).toBeInTheDocument();
    const people = within(screen.getByRole('region', { name: 'Popular design friends' }));
    expect(people.getByRole('button', { name: 'Try Everyone' })).toBeInTheDocument();
    expect(people.queryByRole('button', { name: 'Expand timeframe' })).not.toBeInTheDocument();
  });

  it.each([
    ['Most popular post', 'Replies add 4 points, Reposts 3, Each unique tag 1.'],
    ['Hot topics', 'Tags ranked by the number of tagged posts in the selected period.'],
    ['Popular people', 'Ranked by total followers, across all time.'],
    ['Popular articles', 'Articles from the selected period, ranked by popularity score.'],
    ['Hot images', 'Image posts from the selected period, ranked by popularity score.'],
  ])('opens %s ranking help with the keyboard and returns focus when dismissed', async (title, copy) => {
    const user = userEvent.setup();
    render(<ArenaDashboard />);
    const trigger = screen.getByRole('button', { name: `About ${title}` });
    await user.hover(trigger);
    expect(screen.queryByRole('dialog', { name: `About ${title}` })).not.toBeInTheDocument();
    trigger.focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('dialog', { name: `About ${title}` })).toHaveTextContent(copy);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(screen.queryByRole('dialog', { name: `About ${title}` })).not.toBeInTheDocument();
  });

  it('matches every loading section to its content and ranking limit', () => {
    mocks.weekly.mockReturnValue({ data: undefined, loading: true, error: false, retry: mocks.retry });
    mocks.people.mockReturnValue({ users: [], loading: true, error: null, retry: mocks.retry });
    mocks.topics.mockReturnValue({ tags: [], rawTags: [], isLoading: true, error: null, refetch: vi.fn() });
    render(<ArenaDashboard />);
    for (const title of [
      'Tags',
      'Posts',
      'Posts with replies',
      'Hot topics',
      'Active people',
      'Most popular post',
      'Conversation starters',
      'Popular people',
      'Undiscovered gems',
      'Popular articles',
      'Hot images',
    ]) {
      expect(within(screen.getByRole('region', { name: title })).getByRole('status')).toHaveAttribute(
        'aria-busy',
        'true',
      );
    }
    const section = (name: string) => screen.getByRole('region', { name });
    expect(section('Hot topics').querySelectorAll('li')).toHaveLength(5);
    expect(within(section('Active people')).getAllByTestId('user-list-item-skeleton-full')).toHaveLength(5);
    expect(section('Most popular post').querySelectorAll('[data-arena-post-skeleton]')).toHaveLength(1);
    expect(section('Undiscovered gems').querySelectorAll('[data-arena-post-skeleton]')).toHaveLength(3);
    expect(section('Popular articles').querySelectorAll('[data-arena-post-skeleton]')).toHaveLength(3);
    expect(section('Popular people').querySelectorAll('[data-graph-person-skeleton]')).toHaveLength(5);
    expect(section('Conversation starters').querySelector('[data-arena-visible-count="3"]')).toBeInTheDocument();
  });
  it('opens a ranked tag with the matching monthly post filters', () => {
    mocks.topics.mockReturnValue({
      tags: [],
      rawTags: [{ label: 'art & design', tagged_count: 42, taggers_count: 2, taggers_id: [] }],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    render(<ArenaDashboard />);
    fireEvent.click(screen.getByRole('button', { name: 'art & design tag (42 posts)' }));
    const destination = new URL(mocks.push.mock.calls[0][0], 'http://localhost');
    expect(destination.pathname).toBe('/arena');
    expect(destination.searchParams.get('tag')).toBe('art & design');
    expect(destination.searchParams.get('timeframe')).toBe('this_month');
    expect(destination.searchParams.get('ranking')).toBe('popular');
  });
  it('shows influence stats and follow controls', () => {
    mocks.people.mockReturnValue({
      users: [
        {
          id: 'person',
          name: 'River',
          bio: '',
          image: null,
          avatarUrl: null,
          status: null,
          isFollowing: true,
          counts: { posts: 23, tags: 45, followers: 67, following: 1 },
        },
      ],
      loading: false,
      error: null,
      retry: mocks.retry,
    });
    const { rerender } = render(<ArenaDashboard />);
    const card = within(screen.getByRole('region', { name: 'Active people' }));
    expect(card.getByText('Posts')).toBeInTheDocument();
    expect(card.getByText('23')).toBeInTheDocument();
    expect(card.getByText('Tags')).toBeInTheDocument();
    expect(card.getByText('45')).toBeInTheDocument();
    expect(card.getByRole('link', { name: /River/ })).toHaveAttribute('href', '/profile/person');
    fireEvent.click(card.getByRole('button', { name: 'Unfollow River' }));
    expect(mocks.toggleFollow).toHaveBeenCalledWith('person', true);
    mocks.people.mockReturnValue({ ...mocks.people.mock.results[0].value, loading: true });
    rerender(<ArenaDashboard />);
    expect(card.getByRole('status', { name: 'Loading rankings' })).toBeInTheDocument();
  });
  it('hides a moderated thumbnail, including after moderation changes', () => {
    const candidate: ArenaSnapshotIdea = {
      id: 'author:post',
      author: 'author',
      preview: 'Content warning',
      kind: 'short',
      indexedAt: 1,
      tags: 1,
      taggings: 3,
      replies: 0,
      reposts: 0,
      replyTo: null,
    };
    mocks.hasPost = true;
    mocks.blurred = true;
    mocks.localIdeas = [candidate];
    mocks.weekly.mockReturnValue({
      data: { generatedAt: Date.now(), ideas: [candidate] },
      loading: false,
      error: false,
      retry: mocks.retry,
    });
    const { container, rerender } = render(<ArenaDashboard />);
    expect(container.querySelector('img[src*="sensitive-test-image"]')).toBeNull();
    mocks.blurred = false;
    rerender(<ArenaDashboard />);
    expect(container.querySelector('img[src*="sensitive-test-image"]')).not.toBeNull();
    mocks.blurred = true;
    rerender(<ArenaDashboard />);
    expect(container.querySelector('img[src*="sensitive-test-image"]')).toBeNull();
  });
  it('renders three summaries, seven rankings and one visual card with small outline buttons for the presets', () => {
    render(<ArenaDashboard />);
    expect(screen.getAllByRole('region')).toHaveLength(11);
    const moreLinks = screen.getAllByRole('link', { name: /^(Explore (Arena|Graph)|Popular content|See more):/ });
    expect(moreLinks).toHaveLength(8);
    for (const link of moreLinks) {
      expect(link).toHaveAttribute('data-size', 'sm');
      expect(link).toHaveAttribute('data-variant', 'outline');
    }
    expect(screen.queryByText('Overview')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See more: Popular articles' })).toHaveAttribute(
      'href',
      expect.stringContaining('content=long'),
    );
    expect(screen.getByRole('link', { name: 'Explore Arena: Conversation starters' })).toHaveAttribute(
      'href',
      expect.stringContaining('ranking=replies'),
    );
    expect(screen.getByRole('link', { name: 'See more: Undiscovered gems' })).toHaveAttribute(
      'href',
      expect.stringContaining('ranking=gems'),
    );
    expect(screen.getByRole('link', { name: 'Explore Graph: Popular people' })).toHaveAttribute(
      'href',
      expect.stringContaining('timeframe=all_time'),
    );
    expect(screen.getByRole('link', { name: 'Explore Graph: Popular people' })).toHaveAttribute(
      'href',
      expect.stringContaining('view=graph'),
    );
  });
  it('keeps source failures independent and retries the shared post source', () => {
    mocks.weekly.mockReturnValue({ data: undefined, loading: false, error: true, retry: mocks.retry });
    render(<ArenaDashboard />);
    const popular = within(screen.getByRole('region', { name: 'Most popular post' }));
    fireEvent.click(popular.getByRole('button', { name: 'Try again' }));
    expect(mocks.retry).toHaveBeenCalledOnce();
    const summary = within(screen.getByRole('region', { name: 'Posts' }));
    expect(summary.getByText('Couldn’t load activity.')).toBeInTheDocument();
    expect(summary.queryByText('0')).not.toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Hot topics' })).queryByText('Couldn’t load rankings.'),
    ).not.toBeInTheDocument();
  });
  it('distinguishes loading from a complete empty week', () => {
    mocks.weekly.mockReturnValue({ data: undefined, loading: true, error: false, retry: mocks.retry });
    const { rerender } = render(<ArenaDashboard />);
    expect(within(screen.getByRole('region', { name: 'Most popular post' })).getByRole('status')).toBeInTheDocument();
    const summary = within(screen.getByRole('region', { name: 'Posts' }));
    expect(summary.getByRole('status')).toBeInTheDocument();
    expect(summary.queryByText('0')).not.toBeInTheDocument();
    mocks.weekly.mockReturnValue({
      data: { generatedAt: Date.now(), ideas: [] },
      loading: false,
      error: false,
      retry: mocks.retry,
    });
    rerender(<ArenaDashboard />);
    expect(summary.queryByRole('status')).not.toBeInTheDocument();
    expect(summary.getByText('0', { selector: '.sr-only' })).toBeInTheDocument();
  });
  it('does not display server metadata as unmoderated post copy', () => {
    const candidate: ArenaSnapshotIdea = {
      id: 'author:post',
      author: 'author',
      preview: 'UNMODERATED COPY',
      kind: 'long',
      indexedAt: 1,
      tags: 1,
      taggings: 3,
      replies: 1,
      reposts: 1,
      replyTo: null,
    };
    mocks.weekly.mockReturnValue({
      data: { generatedAt: Date.now(), ideas: [candidate] },
      loading: false,
      error: false,
      retry: mocks.retry,
    });
    render(<ArenaDashboard />);
    expect(screen.queryByText('UNMODERATED COPY')).not.toBeInTheDocument();
    expect(screen.getAllByText('Post unavailable.')).toHaveLength(3);
  });
});

it('shows one popular post and five people in each ranking', () => {
  const users = Array.from({ length: 9 }, (_, index) => ({
    id: `person${index}`,
    name: `Person ${index}`,
    bio: '',
    image: null,
    avatarUrl: null,
    status: null,
    counts: { posts: 5, tags: 3, followers: 10, following: 2 },
  }));
  mocks.people.mockReturnValue({ users, loading: false, error: null, retry: mocks.retry });
  const ideas = Array.from({ length: 4 }, (_, index): ArenaSnapshotIdea => ({
    id: `author:post${index}`,
    author: 'author',
    preview: '',
    kind: 'short',
    indexedAt: Date.now(),
    tags: 4 - index,
    taggings: 10 - index,
    replies: 1,
    reposts: 0,
    replyTo: null,
  }));
  mocks.weekly.mockReturnValue({
    data: { generatedAt: Date.now(), ideas },
    loading: false,
    error: false,
    retry: mocks.retry,
  });
  render(<ArenaDashboard />);
  expect(within(screen.getByRole('region', { name: 'Most popular post' })).getAllByRole('listitem')).toHaveLength(1);
  const tags = within(screen.getByRole('region', { name: 'Tags' }));
  expect(tags.getByText('34', { selector: '.sr-only' })).toBeInTheDocument();
  expect(tags.getByText('Added to posts this month')).toBeInTheDocument();
  expect(within(screen.getByRole('region', { name: 'Active people' })).getAllByRole('listitem')).toHaveLength(5);
  expect(within(screen.getByRole('region', { name: 'Active people' })).getByLabelText('Rank 5')).toHaveTextContent(
    '#5',
  );
  expect(
    within(screen.getByRole('region', { name: 'Popular people' })).getByLabelText('Loading people graph'),
  ).toBeInTheDocument();
});

it('applies the shared timeframe to every card except the fixed all-time follower ranking', () => {
  const { rerender } = render(<ArenaDashboard />);
  expect(mocks.topics).toHaveBeenLastCalledWith({ timeframe: TIMEFRAME.THIS_MONTH, limit: 5, reach: undefined });
  expect(screen.queryByRole('button', { name: /^Timeframe:/ })).not.toBeInTheDocument();
  expect(within(screen.getByRole('region', { name: 'Popular people' })).getByText('All time')).toBeInTheDocument();

  mocks.weekly.mockClear();
  mocks.people.mockClear();
  rerender(<ArenaDashboard timeframe={TIMEFRAME.TODAY} />);
  expect(mocks.weekly.mock.calls.length).toBeGreaterThan(0);
  expect(mocks.weekly.mock.calls.every(([timeframe]) => timeframe === TIMEFRAME.TODAY)).toBe(true);
  expect(mocks.people).toHaveBeenCalledWith(expect.objectContaining({ metric: 'active', timeframe: TIMEFRAME.TODAY }));
  expect(mocks.people).toHaveBeenCalledWith(
    expect.objectContaining({ metric: 'popular', timeframe: TIMEFRAME.ALL_TIME }),
  );
  expect(within(screen.getByRole('region', { name: 'Posts' })).getByText('Today')).toBeInTheDocument();
  expect(within(screen.getByRole('region', { name: 'Tags' })).getByText('Added to posts today')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Popular content: Most popular post' })).toHaveTextContent('Popular content');
  expect(screen.getByRole('link', { name: 'See more: Active people' })).toHaveTextContent('See more');
  expect(screen.getByRole('link', { name: 'See more: Hot topics' })).toHaveTextContent('See more');
  for (const link of screen.getAllByRole('link', { name: /^(Explore (Arena|Graph)|Popular content|See more):/ })) {
    expect(link).toHaveAttribute(
      'href',
      expect.stringContaining(
        link.getAttribute('aria-label') === 'Explore Graph: Popular people' ? 'timeframe=all_time' : 'timeframe=today',
      ),
    );
  }
});

it('uses the shared topic period for its request and tag links', () => {
  mocks.topics.mockReturnValue({
    tags: [],
    rawTags: [{ label: 'pubky', tagged_count: 4, taggers_count: 1, taggers_id: [] }],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  });
  render(<ArenaDashboard timeframe={TIMEFRAME.TODAY} />);
  const topics = within(screen.getByRole('region', { name: 'Hot topics' }));
  expect(mocks.topics).toHaveBeenLastCalledWith({ timeframe: TIMEFRAME.TODAY, limit: 5, reach: undefined });
  fireEvent.click(topics.getByRole('button', { name: 'pubky tag (4 posts)' }));
  expect(mocks.push).toHaveBeenCalledWith(expect.stringContaining('timeframe=today'));
});

it('keeps gems global while other cards follow the selected reach', () => {
  render(<ArenaDashboard reach="friends" />);
  expect(mocks.topics).toHaveBeenLastCalledWith({ timeframe: TIMEFRAME.THIS_MONTH, reach: 'friends', limit: 5 });
  expect(mocks.people.mock.calls.every(([options]) => options.reach === 'friends')).toBe(true);
  expect(mocks.weekly).toHaveBeenCalledWith(TIMEFRAME.THIS_MONTH, 'all', null);
  expect(mocks.weekly).toHaveBeenCalledWith(TIMEFRAME.THIS_MONTH, 'friends', null);
  expect(within(screen.getByRole('region', { name: 'Undiscovered gems' })).getByText('Everyone')).toBeInTheDocument();
  for (const link of screen.getAllByRole('link', { name: /^(Explore (Arena|Graph)|Popular content|See more):/ })) {
    expect(link).toHaveAttribute(
      'href',
      expect.stringContaining(
        link.getAttribute('aria-label') === 'See more: Undiscovered gems' ? 'reach=all' : 'reach=friends',
      ),
    );
  }
});

it('allows eight preview lines for the most popular post and keeps three compact long reads', () => {
  const ideas = Array.from({ length: 4 }, (_, index): ArenaSnapshotIdea => ({
    id: `author:article${index}`,
    author: 'author',
    kind: 'long',
    preview: 'Article title',
    indexedAt: Date.now(),
    tags: 4 - index,
    taggings: 4 - index,
    replies: 1,
    reposts: 0,
    replyTo: null,
  }));
  mocks.hasPost = true;
  mocks.localIdeas = ideas;
  mocks.weekly.mockReturnValue({
    data: { generatedAt: Date.now(), ideas },
    loading: false,
    error: false,
    retry: mocks.retry,
  });
  render(<ArenaDashboard />);
  const popular = within(screen.getByRole('region', { name: 'Most popular post' }));
  expect(popular.queryByTestId('full-post-content')).not.toBeInTheDocument();
  expect(popular.getByText('Article title')).toHaveStyle({ webkitLineClamp: '8' });
  expect(popular.getAllByRole('listitem')).toHaveLength(1);
  expect(within(screen.getByRole('region', { name: 'Popular articles' })).getAllByRole('listitem')).toHaveLength(3);
  for (const preview of within(screen.getByRole('region', { name: 'Popular articles' })).getAllByText(
    'Article title',
  )) {
    expect(preview).toHaveStyle({ webkitLineClamp: '2' });
  }
});

it('uses Arena profile-tag rankings, labels people with the tag and preserves it in all drilldowns', () => {
  render(<ArenaDashboard topic="bitcoin" timeframe={TIMEFRAME.THIS_MONTH} reach="friends" />);
  expect(mocks.people).toHaveBeenCalledWith({
    topic: 'bitcoin',
    timeframe: TIMEFRAME.THIS_MONTH,
    reach: 'friends',
    metric: 'active',
    includeRelationships: true,
  });
  expect(mocks.people).toHaveBeenCalledWith({
    topic: 'bitcoin',
    timeframe: TIMEFRAME.ALL_TIME,
    reach: 'friends',
    metric: 'popular',
    includeRelationships: true,
  });
  expect(screen.getByRole('region', { name: 'Active bitcoin friends' })).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Popular bitcoin friends' })).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Related topics' })).toBeInTheDocument();
  expect(mocks.weekly).toHaveBeenCalledWith(TIMEFRAME.THIS_MONTH, 'friends', 'bitcoin');
  expect(mocks.weekly).toHaveBeenCalledWith(TIMEFRAME.THIS_MONTH, 'all', 'bitcoin');
  for (const link of screen.getAllByRole('link', { name: /^(Explore (Arena|Graph)|Popular content|See more):/ })) {
    const params = new URL(link.getAttribute('href')!, 'http://localhost').searchParams;
    expect(params.get('tag')).toBe('bitcoin');
    expect(params.get('reach')).toBe(
      link.getAttribute('aria-label') === 'See more: Undiscovered gems' ? 'all' : 'friends',
    );
  }
});
