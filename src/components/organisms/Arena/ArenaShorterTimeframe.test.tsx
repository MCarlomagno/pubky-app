import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ArenaShorterTimeframe } from './ArenaShorterTimeframe';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams('tab=dashboard&timeframe=all_time&tag=bitcoin&reach=following'),
}));

it('keeps the selected tag and audience when shortening the timeframe', () => {
  render(<ArenaShorterTimeframe />);
  fireEvent.click(screen.getByRole('button', { name: 'Try This month' }));
  const [url, options] = push.mock.calls[0];
  const params = new URL(url, 'https://arena.example').searchParams;
  expect(Object.fromEntries(params)).toEqual({
    tab: 'dashboard',
    timeframe: 'this_month',
    tag: 'bitcoin',
    reach: 'following',
  });
  expect(options).toEqual({ scroll: false });
});
