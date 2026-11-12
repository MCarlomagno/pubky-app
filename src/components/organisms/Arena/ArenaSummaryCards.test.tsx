import { fireEvent, render, screen, within } from '@testing-library/react';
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
  ...options,
});
beforeEach(() => {
  snapshot.mockReturnValue({ data: { generatedAt: now, ideas: [] }, loading: false, error: false, retry: vi.fn() });
});

it('links the three contributor avatars to their profiles with counts and clear scope', () => {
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
  render(<ArenaSummaryCards isMuted={() => false} timeframe={TIMEFRAME.THIS_MONTH} reach="all" />);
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
