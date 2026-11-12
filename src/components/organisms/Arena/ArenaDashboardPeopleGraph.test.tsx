import { fireEvent, render, screen } from '@testing-library/react';
import type { ComponentType } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { UserStreamUser } from '@/hooks/useUserStream/useUserStream.types';
import { REACH } from '@/stores/home/home.types';
import { ArenaDashboardPeopleGraph } from './ArenaDashboardPeopleGraph';

const mocks = vi.hoisted(() => ({ visible: false, graph: vi.fn(), push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('next/dynamic', async () => {
  const { lazy, Suspense } = await import('react');
  return {
    default: (load: () => Promise<ComponentType<Record<string, unknown>>>) => {
      const Component = lazy(async () => ({ default: await load() }));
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
vi.mock('@/hooks/useViewportObserver/useViewportObserver', () => ({
  useViewportObserver: () => ({ ref: () => {}, isVisible: mocks.visible }),
}));
vi.mock('./ArenaGraph', () => ({
  ArenaPeopleGraph: (props: { onTopic: (topic: string) => void }) => {
    mocks.graph(props);
    return <button onClick={() => props.onTopic('design')}>Explore profile tag</button>;
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.visible = false;
});

it('mounts the five-person graph near the viewport and opens profile tags in the same all-time reach', async () => {
  const users: UserStreamUser[] = [];
  const { rerender } = render(<ArenaDashboardPeopleGraph users={users} reach={REACH.FRIENDS} />);
  expect(mocks.graph).not.toHaveBeenCalled();
  mocks.visible = true;
  rerender(<ArenaDashboardPeopleGraph users={users} reach={REACH.FRIENDS} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Explore profile tag' }));
  expect(mocks.graph).toHaveBeenCalledWith(
    expect.objectContaining({ users, embedded: true, renderLimit: 5, metric: 'popular', topic: null }),
  );
  const destination = new URL(mocks.push.mock.calls[0][0], 'http://localhost');
  expect(Object.fromEntries(destination.searchParams)).toEqual({
    view: 'graph',
    ranking: 'popular',
    content: 'people',
    reach: 'friends',
    timeframe: 'all_time',
    tag: 'design',
  });
});
