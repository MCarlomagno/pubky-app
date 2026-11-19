import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { rankArenaIdeas } from '@/libs/arena/arena';
import type { ArenaSnapshotIdea } from '@/libs/arena/dashboard';
import { REACH } from '@/stores/home/home.types';
import { TIMEFRAME } from '@/stores/hot/hot.types';
import { ArenaDashboardVisuals } from './ArenaDashboardVisuals';

const mocks = vi.hoisted(() => ({
  visible: false,
  results: vi.fn(),
  topics: vi.fn(),
  floor: vi.fn(),
}));
const ideas: ArenaSnapshotIdea[] = Array.from({ length: 4 }, (_, index) => ({
  id: `author:post${index}`,
  author: 'author',
  preview: 'Server copy must never render',
  kind: 'short',
  indexedAt: 1,
  tags: 1,
  taggings: 1,
  replies: index + 1,
  reposts: 0,
  replyTo: null,
}));
vi.mock('@/hooks/useViewportObserver/useViewportObserver', () => ({
  useViewportObserver: () => ({ ref: () => {}, isVisible: mocks.visible }),
}));
vi.mock('@/hooks/useArenaPostResults/useArenaPostResults', () => ({ useArenaPostResults: mocks.results }));
vi.mock('@/hooks/useHotTags/useHotTags', () => ({ useHotTags: mocks.topics }));
vi.mock('@/hooks/useMutedUsers/useMutedUsers', () => ({ useMutedUsers: () => ({ isMuted: () => false }) }));
vi.mock('./ArenaStage', () => ({
  ArenaStage: ({ children, compact }: { children: ReactNode; compact: boolean }) => (
    <div data-testid="stage" data-compact={compact}>
      {children}
    </div>
  ),
}));
vi.mock('./ArenaFloor', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./ArenaFloor')>()),
  ArenaFloor: (props: { ideas: { id: string; preview: string }[]; onSelect: (id: string) => void }) => {
    mocks.floor(props);
    return props.ideas.map((idea) => (
      <button key={idea.id} onClick={() => props.onSelect(idea.id)}>
        {idea.id}: {idea.preview}
      </button>
    ));
  },
}));
vi.mock('./ArenaPostDialog', () => ({
  ArenaPostDialog: ({ idea }: { idea: { id: string } }) => <div role="dialog">{idea.id}</div>,
}));
beforeEach(() => {
  vi.clearAllMocks();
  mocks.visible = false;
  mocks.results.mockReturnValue({
    ranked: rankArenaIdeas(
      ideas.map((idea) => ({ ...idea, preview: 'Moderated local copy' })),
      'replies',
    ),
    preparingCandidates: false,
    error: null,
    streamError: null,
    refresh: vi.fn(),
  });
  mocks.topics.mockReturnValue({
    rawTags: [
      { label: 'design', tagged_count: 3, taggers_id: ['author'], taggers_count: 1 },
      { label: 'writing', tagged_count: 2, taggers_id: ['author'], taggers_count: 1 },
    ],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  });
});

it('defers data work until the row approaches the viewport and keeps the drilldown scoped', () => {
  const { rerender } = render(
    <ArenaDashboardVisuals
      emptyState={<p>No conversations found for these filters.</p>}
      timeframe={TIMEFRAME.THIS_MONTH}
      reach={REACH.FRIENDS}
    />,
  );
  expect(mocks.results).not.toHaveBeenCalled();
  expect(mocks.topics).not.toHaveBeenCalled();
  expect(screen.getByRole('status', { name: 'Loading conversation starters' })).toBeInTheDocument();
  for (const link of screen.getAllByRole('link')) {
    expect(link).toHaveAttribute('href', expect.stringContaining('reach=friends'));
    expect(link).toHaveAttribute('href', expect.stringContaining('timeframe=this_month'));
  }
  expect(screen.queryByRole('region', { name: 'Topic connections' })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Explore Arena: Conversation starters' })).toHaveAttribute(
    'href',
    expect.stringContaining('view=arena'),
  );
  mocks.visible = true;
  rerender(
    <ArenaDashboardVisuals
      emptyState={<p>No conversations found for these filters.</p>}
      timeframe={TIMEFRAME.THIS_MONTH}
      reach={REACH.FRIENDS}
    />,
  );
  expect(mocks.results).toHaveBeenCalledWith(
    expect.objectContaining({
      topic: null,
      metric: 'replies',
      content: 'all',
      showMuted: false,
      reach: REACH.FRIENDS,
      postWindow: expect.objectContaining({ timeframe: TIMEFRAME.THIS_MONTH }),
    }),
  );
  expect(screen.queryByRole('button', { name: 'Choose tag' })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Explore Arena: Conversation starters' })).toHaveAttribute(
    'href',
    expect.stringMatching(/tag=$/),
  );
  expect(mocks.topics).toHaveBeenCalledWith({ timeframe: TIMEFRAME.THIS_MONTH, reach: 'friends', limit: 10 });
});

it('renders three posts ranked by replies using moderated local content and opens the selected post', () => {
  mocks.visible = true;
  render(
    <ArenaDashboardVisuals
      emptyState={<p>No conversations found for these filters.</p>}
      timeframe={TIMEFRAME.THIS_WEEK}
      reach={REACH.ALL}
    />,
  );
  expect(screen.getByTestId('stage')).toHaveAttribute('data-compact', 'true');
  const props = mocks.floor.mock.lastCall![0];
  expect(props.renderLimit).toBe(3);
  expect(props.ideas.map((idea: { id: string }) => idea.id)).toEqual(['author:post3', 'author:post2', 'author:post1']);
  expect(screen.queryByText(/Server copy/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'author:post2: Moderated local copy' }));
  expect(screen.getByRole('dialog')).toHaveTextContent('author:post2');
});

it('follows the Leaderboard tag, including All, in the heading, preview and More link', () => {
  mocks.visible = true;
  const { rerender } = render(
    <ArenaDashboardVisuals
      emptyState={<p>No conversations found for these filters.</p>}
      timeframe={TIMEFRAME.THIS_WEEK}
      reach={REACH.FRIENDS}
      topic="writing"
    />,
  );
  expect(screen.getByRole('heading', { name: 'Conversation starters in #writing' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Choose tag' })).not.toBeInTheDocument();
  expect(mocks.results).toHaveBeenLastCalledWith(expect.objectContaining({ topic: 'writing', reach: REACH.FRIENDS }));
  expect(mocks.floor.mock.lastCall![0].topic).toBe('writing');
  expect(screen.getByRole('link', { name: 'Explore Arena: Conversation starters' })).toHaveAttribute(
    'href',
    expect.stringContaining('tag=writing'),
  );
  rerender(
    <ArenaDashboardVisuals
      emptyState={<p>No conversations found for these filters.</p>}
      timeframe={TIMEFRAME.THIS_WEEK}
      reach={REACH.FRIENDS}
      topic={null}
    />,
  );
  expect(screen.getByRole('heading', { name: 'Conversation starters' })).toBeInTheDocument();
  expect(mocks.results).toHaveBeenLastCalledWith(expect.objectContaining({ topic: null }));
  expect(mocks.floor.mock.lastCall![0].topic).toBeNull();
  expect(screen.getByRole('link', { name: 'Explore Arena: Conversation starters' })).toHaveAttribute(
    'href',
    expect.stringMatching(/tag=$/),
  );
  rerender(
    <ArenaDashboardVisuals
      emptyState={<p>No conversations found for these filters.</p>}
      timeframe={TIMEFRAME.THIS_MONTH}
      reach={REACH.ALL}
      topic={null}
    />,
  );
  expect(mocks.results).toHaveBeenLastCalledWith(
    expect.objectContaining({
      topic: null,
      reach: REACH.ALL,
      postWindow: expect.objectContaining({ timeframe: TIMEFRAME.THIS_MONTH }),
    }),
  );
});

it('loads All posts without waiting for hot-topic suggestions and does not switch to their top tag', () => {
  mocks.visible = true;
  const loadedTopics = mocks.topics();
  mocks.topics.mockReturnValue({ ...loadedTopics, rawTags: [], isLoading: true });
  const { rerender } = render(
    <ArenaDashboardVisuals
      emptyState={<p>No conversations found for these filters.</p>}
      timeframe={TIMEFRAME.THIS_WEEK}
      reach={REACH.ALL}
      topic={null}
    />,
  );
  expect(mocks.results).toHaveBeenLastCalledWith(expect.objectContaining({ topic: null }));
  mocks.topics.mockReturnValue(loadedTopics);
  rerender(
    <ArenaDashboardVisuals
      emptyState={<p>No conversations found for these filters.</p>}
      timeframe={TIMEFRAME.THIS_WEEK}
      reach={REACH.ALL}
      topic={null}
    />,
  );
  expect(mocks.results).toHaveBeenLastCalledWith(expect.objectContaining({ topic: null }));
});

it('keeps the three-card preview skeleton until the post candidates arrive', () => {
  mocks.visible = true;
  mocks.results.mockReturnValue({ ...mocks.results(), preparingCandidates: true, ranked: [] });
  render(
    <ArenaDashboardVisuals
      emptyState={<p>No conversations found for these filters.</p>}
      timeframe={TIMEFRAME.THIS_WEEK}
      reach={REACH.ALL}
    />,
  );
  expect(screen.getByRole('status', { name: 'Loading conversation starters' })).toBeInTheDocument();
  expect(mocks.floor).not.toHaveBeenCalled();
});

it('uses the Leaderboard tag instead of the top global tag, even while suggestions load', () => {
  mocks.visible = true;
  mocks.topics.mockReturnValue({ rawTags: [], isLoading: true, error: null, refetch: vi.fn() });
  const { rerender } = render(
    <ArenaDashboardVisuals
      emptyState={<p>No conversations found for these filters.</p>}
      timeframe={TIMEFRAME.THIS_MONTH}
      reach={REACH.ALL}
      topic="bitcoin"
    />,
  );
  expect(mocks.results).toHaveBeenLastCalledWith(expect.objectContaining({ topic: 'bitcoin' }));
  expect(screen.getByRole('link', { name: 'Explore Arena: Conversation starters' })).toHaveAttribute(
    'href',
    expect.stringContaining('tag=bitcoin'),
  );
  rerender(
    <ArenaDashboardVisuals
      emptyState={<p>No conversations found for these filters.</p>}
      timeframe={TIMEFRAME.THIS_MONTH}
      reach={REACH.ALL}
      topic="pubky"
    />,
  );
  expect(mocks.results).toHaveBeenLastCalledWith(expect.objectContaining({ topic: 'pubky' }));
});
