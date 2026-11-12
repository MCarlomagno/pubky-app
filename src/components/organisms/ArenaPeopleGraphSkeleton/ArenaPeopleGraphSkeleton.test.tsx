import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { ARENA_DASHBOARD_INFLUENTIAL_LIMIT } from '@/libs/arena/dashboard';
import { ArenaPeopleGraphSkeleton } from './ArenaPeopleGraphSkeleton';

it('shows the ranked people count without exposing placeholder nodes as interactive content', () => {
  const { container, rerender } = render(<ArenaPeopleGraphSkeleton />);
  expect(screen.getByRole('status', { name: 'Loading people graph' })).toHaveAttribute('aria-busy', 'true');
  expect(container.querySelectorAll('[data-graph-person-skeleton]')).toHaveLength(ARENA_DASHBOARD_INFLUENTIAL_LIMIT);
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  rerender(<ArenaPeopleGraphSkeleton count={2} />);
  expect(container.querySelectorAll('[data-graph-person-skeleton]')).toHaveLength(2);
});
