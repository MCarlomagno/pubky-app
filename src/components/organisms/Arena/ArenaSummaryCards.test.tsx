import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { getUserProfileUrl } from '@/app/routes';
import type { useArenaSnapshot } from '@/hooks/useArenaSnapshot/useArenaSnapshot';
import type { ArenaSnapshotIdea } from '@/libs/arena/dashboard';
import { TIMEFRAME } from '@/stores/hot/hot.types';
import { ArenaSummaryCards } from './ArenaSummaryCards';

const snapshot = vi.hoisted(() => vi.fn<typeof useArenaSnapshot>());
vi.mock('@/hooks/useArenaSnapshot/useArenaSnapshot', () => ({ useArenaSnapshot: snapshot }));
vi.mock('@/hooks/useUserProfile/useUserProfile', () => ({
  useUserProfile: (id: string) => ({ profile: { name: id, avatarUrl: '/avatar.png' }, isLoading: false }),
}));
const now = Date.now();
const post = (id: string, author: string, options: Partial<ArenaSnapshotIdea> = {}): ArenaSnapshotIdea => ({
  id,
  author,
  indexedAt: now,
  preview: '',
  kind: 'short',
  tags: 0,
  taggings: 0,
  replies: 0,
  reposts: 0,
  replyTo: null,
  isRepost: false,
  ...options,
});
beforeEach(() => {
  snapshot.mockReturnValue({ data: { generatedAt: now, ideas: [] }, loading: false, error: false, retry: vi.fn() });
});

it('uses a 24-hour clock for the hourly leaderboard bars', () => {
  render(<ArenaSummaryCards isMuted={() => false} timeframe={TIMEFRAME.TODAY} reach="all" />);
  const bars = within(screen.getByRole('group', { name: 'Posts by hour' })).getAllByRole('img');
  expect(bars[0]).toHaveAttribute('aria-label', expect.stringMatching(/^([01]\d|2[0-3]):00:/));
});

it('labels all-time chart intervals with years and keeps the number of bars bounded', () => {
  snapshot.mockReturnValue({
    data: {
      generatedAt: now,
      ideas: [post('old', 'Writer', { indexedAt: now - 1000 * 86400000 }), post('new', 'Writer')],
    },
    loading: false,
    error: false,
    retry: vi.fn(),
  });
  render(<ArenaSummaryCards isMuted={() => false} timeframe={TIMEFRAME.ALL_TIME} reach="all" topic="bitcoin" />);
  const bars = within(screen.getByRole('group', { name: 'Posts by period' })).getAllByRole('img');
  expect(bars.length).toBeLessThanOrEqual(32);
  expect(bars[0]).toHaveAttribute('aria-label', expect.stringMatching(/20\d{2}.*–.*20\d{2}/));
  expect(screen.getByText('All time')).toBeInTheDocument();
});

it.each(['all', 'following', 'friends', 'network'] as const)('shows contributor avatars and counts for %s', (reach) => {
  snapshot.mockReturnValue({
    data: {
      generatedAt: now,
      ideas: [
        post('one', 'Writer', {
          taggings: 3,
          taggers: [{ id: 'Tagger', count: 3 }],
          replies: 1,
          repliers: [{ id: 'Replier', count: 1 }],
        }),
        post('two', 'Writer'),
      ],
    },
    loading: false,
    error: false,
    retry: vi.fn(),
  });
  render(<ArenaSummaryCards isMuted={() => false} timeframe={TIMEFRAME.THIS_MONTH} reach={reach} />);
  expect(snapshot).toHaveBeenLastCalledWith(TIMEFRAME.THIS_MONTH, reach, null);
  for (const [title, description, id] of [
    ['Tags', 'Top tagger on these posts: Tagger · 3 tags', 'Tagger'],
    ['Posts', 'Top poster in this timeframe: Writer · 2 posts', 'Writer'],
    ['Posts with replies', 'Top commenter on these posts: Replier · 1 reply', 'Replier'],
  ]) {
    const card = screen.getByRole('region', { name: title });
    const link = within(card).getByRole('link', { name: description });
    expect(link).toHaveAttribute('href', getUserProfileUrl(id));
    expect(link.closest('[data-slot="card-action"]')).not.toBeNull();
  }
});

it('does not invent leaders for empty results or incomplete tag attribution', () => {
  const { rerender } = render(<ArenaSummaryCards isMuted={() => false} timeframe={TIMEFRAME.THIS_MONTH} reach="all" />);
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
  snapshot.mockReturnValue({
    data: { generatedAt: now, ideas: [post('one', 'Writer', { taggings: 2, taggers: null })] },
    loading: false,
    error: false,
    retry: vi.fn(),
  });
  rerender(<ArenaSummaryCards isMuted={() => false} timeframe={TIMEFRAME.THIS_MONTH} reach="all" />);
  expect(within(screen.getByRole('region', { name: 'Tags' })).queryByRole('link')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Top poster in this timeframe: Writer · 1 post' })).toBeInTheDocument();
});

it('switches post coverage with the keyboard and keeps the selected metric when filters change', async () => {
  const user = userEvent.setup();
  const retry = vi.fn();
  snapshot.mockReturnValue({
    data: {
      generatedAt: now,
      ideas: [
        post('one', 'Writer', {
          taggings: 3,
          taggers: [{ id: 'Tagger', count: 3 }],
          replies: 1,
          repliers: [{ id: 'Replier', count: 1 }],
        }),
        post('two', 'Other', { taggings: 1, taggers: [{ id: 'Tagger', count: 1 }], reposts: 7 }),
        post('three', 'Other'),
      ],
    },
    loading: false,
    error: false,
    retry,
  });
  const { rerender } = render(<ArenaSummaryCards isMuted={() => false} timeframe={TIMEFRAME.THIS_MONTH} reach="all" />);
  const trigger = screen.getByRole('button', { name: 'Posts with replies' });
  trigger.focus();
  await user.keyboard('{Enter}');
  expect(screen.getByRole('menuitem', { name: 'Replies' })).toHaveAttribute('aria-current', 'true');
  await user.keyboard('{Home}{ArrowDown}{Enter}');
  const card = screen.getByRole('region', { name: 'Posts with tags' });
  expect(within(card).getByText('67%', { selector: '.sr-only' })).toBeInTheDocument();
  expect(within(card).getByText('2 of 3 posts')).toBeInTheDocument();
  expect(within(card).getByRole('img', { name: '2 posts with tags, 1 without tags' })).toBeInTheDocument();
  expect(within(card).getByRole('link', { name: 'Top tagger on these posts: Tagger · 4 tags' })).toBeInTheDocument();
  expect(retry).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Posts with tags' }));
  await user.click(screen.getByRole('menuitem', { name: 'Reposts' }));
  const repostCard = screen.getByRole('region', { name: 'Posts with reposts' });
  expect(within(repostCard).getByText('33%', { selector: '.sr-only' })).toBeInTheDocument();
  expect(within(repostCard).getByText('1 of 3 posts')).toBeInTheDocument();
  expect(within(repostCard).getByRole('img', { name: '1 posts with reposts, 2 without reposts' })).toBeInTheDocument();
  expect(within(repostCard).queryByRole('link')).not.toBeInTheDocument();
  rerender(
    <ArenaSummaryCards isMuted={(author) => author === 'Writer'} timeframe={TIMEFRAME.THIS_MONTH} reach="all" />,
  );
  expect(
    within(screen.getByRole('region', { name: 'Posts with reposts' })).getByText('1 of 2 posts'),
  ).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Posts with reposts' }));
  await user.click(screen.getByRole('menuitem', { name: 'Replies' }));
  expect(
    within(screen.getByRole('region', { name: 'Posts with replies' })).getByText('0 of 2 posts'),
  ).toBeInTheDocument();
});

it('clears contributor avatars while a different timeframe loads', () => {
  snapshot.mockReturnValue({
    data: { generatedAt: now, ideas: [post('one', 'Writer')] },
    loading: false,
    error: false,
    retry: vi.fn(),
  });
  const { rerender } = render(<ArenaSummaryCards isMuted={() => false} timeframe={TIMEFRAME.THIS_MONTH} reach="all" />);
  expect(screen.getByRole('link')).toBeInTheDocument();
  snapshot.mockReturnValue({ data: undefined, loading: true, error: false, retry: vi.fn() });
  rerender(<ArenaSummaryCards isMuted={() => false} timeframe={TIMEFRAME.TODAY} reach="all" />);
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
  expect(screen.getAllByRole('status')).toHaveLength(3);
});

it('shows the cached top reposter only when selected and a skeleton while another period loads', async () => {
  const user = userEvent.setup();
  const retry = vi.fn();
  snapshot.mockReturnValue({
    data: {
      generatedAt: now,
      ideas: [
        post('one', 'Sharer', { isRepost: true }),
        post('two', 'Sharer', { isRepost: true }),
        post('three', 'Writer', { reposts: 50 }),
      ],
    },
    loading: false,
    error: false,
    retry,
  });
  const { rerender } = render(<ArenaSummaryCards isMuted={() => false} timeframe={TIMEFRAME.THIS_MONTH} reach="all" />);
  expect(screen.queryByText('Top reposter')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Posts with replies' }));
  await user.click(screen.getByRole('menuitem', { name: 'Reposts' }));
  const card = screen.getByRole('region', { name: 'Posts with reposts' });
  expect(
    within(card).getByRole('link', { name: 'Top reposter in this timeframe: Sharer · 2 reposts' }),
  ).toHaveAttribute('href', getUserProfileUrl('Sharer'));
  expect(within(card).getByText('1 of 3 posts')).toBeInTheDocument();
  expect(retry).not.toHaveBeenCalled();
  snapshot.mockReturnValue({ data: undefined, loading: true, error: false, retry });
  rerender(<ArenaSummaryCards isMuted={() => false} timeframe={TIMEFRAME.TODAY} reach="all" />);
  expect(within(card).queryByRole('link')).not.toBeInTheDocument();
  expect(within(card).getByRole('status')).toBeInTheDocument();
  expect(card.querySelector('[data-slot="card-action"] [data-slot="skeleton"]')).not.toBeNull();
  snapshot.mockReturnValue({
    data: { generatedAt: now, ideas: [post('new', 'Other', { isRepost: true })] },
    loading: false,
    error: false,
    retry,
  });
  rerender(<ArenaSummaryCards isMuted={() => false} timeframe={TIMEFRAME.TODAY} reach="all" />);
  expect(
    within(card).getByRole('link', { name: 'Top reposter in this timeframe: Other · 1 repost' }),
  ).toBeInTheDocument();
});

it('updates totals and leaders together when an author is muted', () => {
  snapshot.mockReturnValue({
    data: {
      generatedAt: now,
      ideas: [
        post('one', 'Writer', {
          taggings: 3,
          taggers: [{ id: 'Tagger', count: 3 }],
          replies: 1,
          repliers: [{ id: 'Replier', count: 1 }],
        }),
        post('two', 'Other'),
      ],
    },
    loading: false,
    error: false,
    retry: vi.fn(),
  });
  const { rerender } = render(<ArenaSummaryCards isMuted={() => false} timeframe={TIMEFRAME.THIS_MONTH} reach="all" />);
  expect(screen.getAllByRole('link')).toHaveLength(3);
  rerender(
    <ArenaSummaryCards isMuted={(author) => author === 'Writer'} timeframe={TIMEFRAME.THIS_MONTH} reach="all" />,
  );
  expect(screen.getAllByRole('link')).toHaveLength(1);
  expect(screen.getByRole('link', { name: 'Top poster in this timeframe: Other · 1 post' })).toBeInTheDocument();
  expect(
    within(screen.getByRole('region', { name: 'Tags' })).getByText('0', { selector: ':not([aria-hidden="true"])' }),
  ).toBeInTheDocument();
  expect(
    within(screen.getByRole('region', { name: 'Posts with replies' })).getByText('0 of 1 posts'),
  ).toBeInTheDocument();
});

it('allows retrying failed activity from any summary card and retains previous data on refresh failure', () => {
  const retry = vi.fn();
  snapshot.mockReturnValue({ data: undefined, loading: false, error: true, retry });
  const { rerender } = render(<ArenaSummaryCards isMuted={() => false} timeframe={TIMEFRAME.THIS_MONTH} reach="all" />);
  for (const button of screen.getAllByRole('button', { name: 'Try again' })) fireEvent.click(button);
  expect(retry).toHaveBeenCalledTimes(3);
  snapshot.mockReturnValue({
    data: { generatedAt: now, ideas: [post('one', 'Writer')] },
    loading: false,
    error: true,
    retry,
  });
  rerender(<ArenaSummaryCards isMuted={() => false} timeframe={TIMEFRAME.THIS_MONTH} reach="all" />);
  expect(screen.getAllByText('Showing previous activity.')).toHaveLength(3);
  expect(screen.getByRole('link', { name: 'Top poster in this timeframe: Writer · 1 post' })).toBeInTheDocument();
});
