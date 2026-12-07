import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { getArenaSnapshotTimeframes } from '@/libs/arena/dashboard';
import { REACH } from '@/stores/home/home.types';
import { TIMEFRAME } from '@/stores/hot/hot.types';
import { ArenaEmptyState } from './ArenaEmptyState';

it('expands one step without changing the other filters', () => {
  const onChange = vi.fn();
  render(
    <ArenaEmptyState
      message="No posts found for these filters."
      filters={{ reach: REACH.FRIENDS, timeframe: TIMEFRAME.TODAY, topic: 'design' }}
      onChange={onChange}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Expand timeframe' }));
  expect(onChange).toHaveBeenLastCalledWith({ timeframe: TIMEFRAME.THIS_WEEK });
  fireEvent.click(screen.getByRole('button', { name: 'Try Everyone' }));
  expect(onChange).toHaveBeenLastCalledWith({ reach: REACH.ALL });
  fireEvent.click(screen.getByRole('button', { name: 'Clear topic' }));
  expect(onChange).toHaveBeenLastCalledWith({ topic: null });
});

it.each([TIMEFRAME.THIS_MONTH, TIMEFRAME.ALL_TIME])('omits unavailable actions for a %s leaderboard', (timeframe) => {
  render(
    <ArenaEmptyState
      message="No people found for these filters."
      filters={{ reach: REACH.ALL, timeframe, topic: null }}
      availableTimeframes={getArenaSnapshotTimeframes(null)}
      onChange={vi.fn()}
    />,
  );
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('Check back as new activity appears.');
});
