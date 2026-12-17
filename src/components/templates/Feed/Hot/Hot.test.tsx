import { createPortal } from 'react-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as intl from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ArenaDashboard } from '@/organisms/Arena/ArenaDashboard';
import { ArenaSummaryCards } from '@/organisms/Arena/ArenaSummaryCards';
import { useAuthStore } from '@/stores/auth/auth.store';
import { TIMEFRAME } from '@/stores/hot/hot.types';
import { mockSession } from '@/test-utils/pubky';
import { resetViewport, setMobileViewport } from '@/test-utils/viewport';
import { Hot } from './Hot';

vi.mock('@/libs/arena/prizes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/arena/prizes')>()),
  monthlyPrize: {
    tag: 'freedom',
    startsAt: '2026-12-01T00:00:00Z',
    endsAt: '2026-12-31T18:00:00Z',
    amount: 50000,
    brief: null,
  },
  pastWinners: [],
  sampleWinners: [],
}));

vi.mock('@/organisms/DialogNewPost/DialogNewPost', () => ({
  DialogNewPost: ({ initialTag }: { initialTag?: string }) => <div role="dialog">{initialTag}</div>,
}));

const navigation = vi.hoisted(() => ({ search: 'view=arena', push: vi.fn(), replace: vi.fn() }));
vi.mock('@/hooks/useRequireAuth/useRequireAuth', () => ({
  useRequireAuth: () => ({
    requireAuth: (action: () => void) => {
      if (useAuthStore.getState().currentUserPubky) action();
    },
  }),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: navigation.push, replace: navigation.replace }),
  usePathname: () => '/arena',
  useSearchParams: () => new URLSearchParams(navigation.search),
}));
vi.mock('@/hooks/useHotTags/useHotTags', () => ({
  useHotTags: () => ({ rawTags: [{ label: 'bitcoin', tagged_count: 2, taggers_count: 1, taggers_id: [] }] }),
}));
vi.mock('@/hooks/useAwards/useAwards', () => ({ useAwardNotificationCount: () => 2 }));
vi.mock('@/hooks/useArenaSnapshot/useArenaSnapshot', () => ({
  useArenaSnapshot: () => ({
    data: { generatedAt: Date.now(), ideas: [] },
    loading: false,
    error: false,
    retry: vi.fn(),
  }),
}));
vi.mock('@/organisms/Awards/AwardsPage', () => ({
  AwardsPage: ({ controlsTarget }: { controlsTarget?: HTMLElement | null }) => (
    <>
      <div>Awards gallery</div>
      {controlsTarget ? (
        createPortal(<button aria-label="Awards view" />, controlsTarget)
      ) : (
        <button aria-label="Awards view" />
      )}
    </>
  ),
}));
vi.mock('@/organisms/Arena/ArenaDashboard', () => ({
  ArenaDashboard: ({
    timeframe = TIMEFRAME.THIS_MONTH,
    reach = 'all',
    topic,
    coverage,
    onCoverageChange,
  }: React.ComponentProps<typeof ArenaDashboard>) => (
    <>
      <div data-timeframe={timeframe} data-reach={reach} data-topic={topic ?? ''}>
        Six Arena cards
      </div>
      <ArenaSummaryCards
        isMuted={() => false}
        timeframe={timeframe}
        reach={reach}
        topic={topic}
        coverage={coverage}
        onCoverageChange={onCoverageChange}
      />
    </>
  ),
}));
vi.mock('@/organisms/Arena/Arena', () => ({
  Arena: ({ mobileFiltersOpen, selectedView }: { mobileFiltersOpen?: boolean; selectedView?: string }) => (
    <div data-testid="arena" data-filters-open={mobileFiltersOpen} data-view={selectedView}>
      Arena content
    </div>
  ),
}));
vi.mock('@/organisms/ContentLayout/ContentLayout', () => ({
  ContentLayout: ({
    children,
    showLeftSidebar,
    showRightSidebar,
  }: {
    children: React.ReactNode;
    showLeftSidebar: boolean;
    showRightSidebar: boolean;
  }) => (
    <main data-left-sidebar={showLeftSidebar} data-right-sidebar={showRightSidebar}>
      {children}
    </main>
  ),
}));

beforeEach(() => {
  vi.spyOn(intl, 'useNow').mockReturnValue(new Date('2026-12-16T12:00:00Z'));
});

describe('Hot', () => {
  beforeEach(() => {
    useAuthStore.setState({ currentUserPubky: null, session: null, sessionReference: null, restoreStatus: 'idle' });
    navigation.search = 'view=arena';
    navigation.push.mockReset();
    navigation.replace.mockReset();
  });
  afterEach(resetViewport);
  it.each(['Tags', 'Reposts'])(
    'keeps %s selected across filter remounts and resets it to Replies',
    async (coverage) => {
      useAuthStore.setState({ currentUserPubky: 'a'.repeat(52), session: mockSession(), restoreStatus: 'ready' });
      navigation.search = 'tab=dashboard';
      const user = userEvent.setup();
      const { rerender } = render(<Hot />);
      await user.click(screen.getByRole('button', { name: 'Posts with replies' }));
      await user.click(screen.getByRole('menuitem', { name: coverage }));
      for (const search of [
        'tab=dashboard&timeframe=this_week',
        'tab=dashboard&timeframe=this_week&reach=following',
        'tab=dashboard&timeframe=this_week&reach=following&tag=bitcoin',
        'tab=dashboard',
      ]) {
        navigation.search = search;
        rerender(<Hot />);
        expect(screen.getByRole('button', { name: `Posts with ${coverage.toLowerCase()}` })).toBeInTheDocument();
      }
      await user.click(screen.getByRole('button', { name: 'Reset filters' }));
      expect(navigation.push).toHaveBeenLastCalledWith('/arena');
      expect(screen.getByRole('button', { name: 'Posts with replies' })).toBeInTheDocument();
      navigation.search = '';
      rerender(<Hot />);
      expect(screen.getByRole('button', { name: 'Posts with replies' })).toBeInTheDocument();
    },
  );
  it.each([false, true])(
    'places the awards selector in desktop navigation or mobile content (mobile: %s)',
    (mobile) => {
      if (mobile) setMobileViewport();
      navigation.search = 'tab=awards';
      const { container } = render(<Hot />);
      const selector = screen.getByRole('button', { name: 'Awards view' });
      const navigationRow = container.querySelector('[data-arena-navigation]');
      expect(navigationRow).toBeInTheDocument();
      expect(navigationRow?.contains(selector)).toBe(!mobile);
      if (mobile) expect(screen.getByRole('tabpanel')).toContainElement(selector);
      expect(screen.getAllByRole('button', { name: 'Awards view' })).toHaveLength(1);
    },
  );

  it('places Arena in a full-width native shell without the old sidebars', () => {
    render(<Hot />);
    expect(screen.getByText('Arena content')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Arena' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getAllByRole('tab')).toEqual([
      screen.getByRole('tab', { name: 'Leaderboard' }),
      screen.getByRole('tab', { name: 'Arena' }),
      screen.getByRole('tab', { name: 'Graph' }),
      screen.getByRole('tab', { name: /Awards/ }),
      screen.getByRole('tab', { name: 'Challenges' }),
    ]);
    expect(screen.getByLabelText('2 new awards')).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveAttribute('data-left-sidebar', 'false');
    expect(screen.getByRole('main')).toHaveAttribute('data-right-sidebar', 'false');
  });

  it.each(['arena', 'graph'])('keeps Awards and Challenges accessible as icons on %s', (tab) => {
    navigation.search = `tab=${tab}`;
    render(<Hot />);
    for (const label of ['Awards', 'Challenges']) {
      const trigger = screen.getByRole('tab', { name: new RegExp(label) });
      expect(trigger).toHaveAttribute('title', label);
      expect(screen.getByText(label)).toHaveClass('sr-only');
    }
    expect(screen.getByLabelText('2 new awards')).toBeInTheDocument();
  });

  it.each(['dashboard', 'awards', 'challenges'])('shows both tab labels on %s', (tab) => {
    navigation.search = `tab=${tab}`;
    render(<Hot />);
    expect(screen.getByText('Awards')).not.toHaveClass('sr-only');
    expect(screen.getByText('Challenges')).not.toHaveClass('sr-only');
  });

  it('links from the leaderboard to Challenges and preserves the browsing filters', () => {
    navigation.search = 'tab=dashboard&tag=music';
    render(<Hot />);
    const url = '/arena?tag=music&tab=challenges';
    expect(screen.getByRole('link', { name: /December challenge/ })).toHaveAttribute('href', url);
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Challenges' }), { button: 0, ctrlKey: false });
    expect(navigation.push).toHaveBeenCalledWith(url);
  });

  it('replaces a legacy Prizes URL with Challenges while keeping the filters', () => {
    navigation.search = 'tab=prizes&tag=music';
    render(<Hot />);
    expect(screen.getByRole('tab', { name: 'Challenges' })).toHaveAttribute('aria-selected', 'true');
    expect(navigation.replace).toHaveBeenCalledWith('/arena?tag=music&tab=challenges', { scroll: false });
    expect(navigation.push).not.toHaveBeenCalled();
  });

  it('opens the normal composer for the challenge topic independently of the current filter', () => {
    navigation.search = 'tab=challenges&tag=music';
    useAuthStore.setState({ currentUserPubky: 'a'.repeat(52), session: mockSession(), restoreStatus: 'ready' });
    render(<Hot />);
    expect(screen.getByRole('tab', { name: 'Challenges' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { name: 'December challenge' })).toBeInTheDocument();
    expect(screen.queryByText('Six Arena cards')).not.toBeInTheDocument();
    expect(screen.queryByText(/200 words/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Example prize/)).not.toBeInTheDocument();
    const topic = screen.getByRole('link', { name: 'freedom' });
    expect(topic).toHaveAttribute('href', expect.stringContaining('tag=freedom'));
    expect(screen.getByRole('link', { name: 'Explore contributions' })).toHaveAttribute(
      'href',
      topic.getAttribute('href'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Contribute' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('freedom');
  });

  it('opens ranking settings from the mobile header', () => {
    setMobileViewport();
    render(<Hot />);
    expect(screen.getByTestId('arena')).toHaveAttribute('data-filters-open', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Open filters' }));
    expect(screen.getByTestId('arena')).toHaveAttribute('data-filters-open', 'true');
  });

  it('opens Leaderboard filters in the shared mobile drawer', () => {
    navigation.search = '';
    setMobileViewport();
    render(<Hot />);
    expect(screen.getByText('Six Arena cards')).toBeInTheDocument();
    expect(screen.queryByTestId('arena')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Timeframe:/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open filters' }));
    expect(screen.getByRole('region', { name: 'Leaderboard filters' })).toBeVisible();
    expect(screen.queryByText('Overview')).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Leaderboard' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Six Arena cards')).toHaveAttribute('data-timeframe', 'this_month');
    expect(screen.getAllByRole('button', { name: /^Timeframe:/ })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Timeframe: This month' })).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Rank by:/ })).not.toBeInTheDocument();
    expect(screen.getByText('Six Arena cards').closest('[role=tabpanel]')).toHaveAttribute('inert');
  });

  it('restores cards when navigation removes the filter query', () => {
    const { rerender } = render(<Hot />);
    navigation.search = '';
    rerender(<Hot />);
    expect(screen.getByText('Six Arena cards')).toBeInTheDocument();
  });

  it('hides controls on Awards and resets the mobile drawer when leaving Arena', () => {
    setMobileViewport();
    const { rerender } = render(<Hot />);
    fireEvent.click(screen.getByRole('button', { name: 'Open filters' }));
    navigation.search = 'view=arena&tab=awards';
    rerender(<Hot />);
    expect(screen.getByText('Awards gallery')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open filters' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('arena')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Timeframe:/ })).not.toBeInTheDocument();
    navigation.search = 'view=arena&tab=arena';
    rerender(<Hot />);
    expect(screen.getByTestId('arena')).toHaveAttribute('data-filters-open', 'false');
  });

  it('preserves Arena filters when choosing another tab', () => {
    navigation.search = 'view=list&tag=pubky';
    render(<Hot />);
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Leaderboard' }), { button: 0, ctrlKey: false });
    expect(navigation.push).toHaveBeenCalledWith('/arena?view=list&tag=pubky&tab=dashboard');
  });

  it('opens Graph as the third tab, preserving the shared filters in both directions', () => {
    navigation.search = 'tab=arena&view=arena&tag=bitcoin&ranking=replies&content=all&timeframe=this_month&reach=all';
    const { rerender } = render(<Hot />);
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Graph' }), { button: 0, ctrlKey: false });
    expect(navigation.push).toHaveBeenLastCalledWith(
      '/arena?view=graph&ranking=replies&content=all&reach=all&timeframe=this_month&tag=bitcoin&tab=graph',
    );
    navigation.search = 'tab=graph&view=graph&tag=bitcoin&ranking=replies&content=all&timeframe=this_month&reach=all';
    rerender(<Hot />);
    expect(screen.getByRole('tab', { name: 'Graph' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('arena')).toHaveAttribute('data-view', 'graph');
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Arena' }), { button: 0, ctrlKey: false });
    expect(navigation.push).toHaveBeenLastCalledWith(
      '/arena?view=arena&ranking=replies&content=all&reach=all&timeframe=this_month&tag=bitcoin&tab=arena',
    );
  });

  it('updates the shared period in the URL and restores it on navigation', async () => {
    navigation.search = 'tab=dashboard&timeframe=this_week&tag=pubky';
    const user = userEvent.setup();
    const { rerender } = render(<Hot />);
    await user.click(screen.getByRole('button', { name: 'Timeframe: This week' }));
    expect(screen.getByRole('menuitem', { name: 'All time' })).not.toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('menuitem', { name: 'This month' }));
    expect(navigation.push).toHaveBeenCalledWith('/arena?timeframe=this_month&tag=pubky&tab=dashboard');
    navigation.search = 'timeframe=this_month&tag=pubky&tab=dashboard';
    rerender(<Hot />);
    expect(screen.getByText('Six Arena cards')).toHaveAttribute('data-timeframe', 'this_month');
    expect(screen.getByRole('button', { name: 'Timeframe: This month' })).toBeVisible();
  });

  it.each(['all_time', 'invalid'])('falls back to this month for the unavailable untagged period %s', (timeframe) => {
    navigation.search = `tab=dashboard&timeframe=${timeframe}`;
    render(<Hot />);
    expect(screen.getByRole('button', { name: 'Timeframe: This month' })).toBeVisible();
    expect(screen.getByText('Six Arena cards')).toHaveAttribute('data-timeframe', 'this_month');
  });

  it('enables All time only for a selected tag and restores This month when that tag is cleared', async () => {
    navigation.search = 'tab=dashboard&timeframe=this_month';
    const user = userEvent.setup();
    const { rerender } = render(<Hot />);
    await user.click(screen.getByRole('button', { name: 'Timeframe: This month' }));
    expect(screen.getByRole('menuitem', { name: 'All time' })).toHaveAttribute('aria-disabled', 'true');
    await user.keyboard('{Escape}');
    navigation.search = 'tab=dashboard&tag=bitcoin';
    rerender(<Hot />);
    expect(screen.getByRole('button', { name: 'Timeframe: This month' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Timeframe: This month' }));
    await user.click(screen.getByRole('menuitem', { name: 'All time' }));
    expect(navigation.push).toHaveBeenLastCalledWith('/arena?timeframe=all_time&tag=bitcoin&tab=dashboard');
    navigation.search = 'tab=dashboard&timeframe=all_time&tag=bitcoin';
    rerender(<Hot />);
    expect(screen.getByText('Six Arena cards')).toHaveAttribute('data-timeframe', 'all_time');
    await user.click(screen.getByRole('button', { name: 'Choose tag' }));
    await user.click(screen.getByRole('button', { name: 'Reset tag filter to all' }));
    expect(navigation.push).toHaveBeenLastCalledWith('/arena?timeframe=this_month&tag=&tab=dashboard');
  });

  it.each([false, true])('resets Leaderboard to the account defaults (signed in: %s)', (signedIn) => {
    useAuthStore.setState({
      currentUserPubky: signedIn ? 'a'.repeat(52) : null,
      session: signedIn ? mockSession() : null,
      restoreStatus: signedIn ? 'ready' : 'idle',
    });
    navigation.search = 'tab=dashboard&timeframe=this_week&reach=all&tag=bitcoin';
    const { rerender } = render(<Hot />);
    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(navigation.push).toHaveBeenLastCalledWith('/arena');
    navigation.search = '';
    rerender(<Hot />);
    expect(screen.getByText('Six Arena cards')).toHaveAttribute('data-timeframe', 'this_month');
    expect(screen.getByText('Six Arena cards')).toHaveAttribute('data-topic', '');
    expect(screen.getByText('Six Arena cards')).toHaveAttribute('data-reach', signedIn ? 'friends' : 'all');
  });
});

it('updates Leaderboard reach and restores it with the selected period', async () => {
  useAuthStore.setState({ currentUserPubky: 'a'.repeat(52), session: mockSession(), restoreStatus: 'ready' });
  navigation.search = 'tab=dashboard&timeframe=this_week&reach=all';
  const user = userEvent.setup();
  const { rerender } = render(<Hot />);
  expect(screen.getByRole('button', { name: 'Reach: Everyone' })).toHaveTextContent('Everyone');
  await user.click(screen.getByRole('button', { name: 'Reach: Everyone' }));
  await user.click(screen.getByRole('radio', { name: 'Friends' }));
  expect(navigation.push).toHaveBeenCalledWith('/arena?reach=friends&timeframe=this_week&tab=dashboard');
  navigation.search = 'tab=dashboard&timeframe=this_week&reach=friends';
  rerender(<Hot />);
  expect(screen.getByText('Six Arena cards')).toHaveAttribute('data-reach', 'friends');
  expect(screen.getByRole('button', { name: 'Reach: Friends' })).toHaveTextContent('Friends');
  useAuthStore.setState({ currentUserPubky: null, session: null, sessionReference: null, restoreStatus: 'idle' });
});

it('uses the shared tag picker and restores the selected tag through the URL', async () => {
  navigation.search = 'tab=dashboard&timeframe=this_month';
  const user = userEvent.setup();
  const { rerender } = render(<Hot />);
  expect(screen.getByRole('button', { name: 'Choose tag' })).toHaveTextContent('All');
  await user.click(screen.getByRole('button', { name: 'Choose tag' }));
  await user.click(screen.getByRole('button', { name: 'bitcoin tag (2 posts)' }));
  expect(navigation.push).toHaveBeenCalledWith('/arena?timeframe=this_month&tag=bitcoin&tab=dashboard');
  navigation.search = 'tab=dashboard&timeframe=this_month&tag=bitcoin';
  rerender(<Hot />);
  expect(screen.getByText('Six Arena cards')).toHaveAttribute('data-topic', 'bitcoin');
  expect(screen.getByRole('button', { name: 'Choose tag' })).toHaveTextContent('bitcoin');
  await user.click(screen.getByRole('button', { name: 'Choose tag' }));
  await user.click(screen.getByRole('button', { name: 'Reset tag filter to all' }));
  expect(navigation.push).toHaveBeenLastCalledWith('/arena?timeframe=this_month&tag=&tab=dashboard');
  navigation.search = 'tab=dashboard&timeframe=this_month';
  rerender(<Hot />);
  expect(screen.getByText('Six Arena cards')).toHaveAttribute('data-topic', '');
});

it('defaults to Friends when signed in, Everyone for guests, and honors an explicit reach', () => {
  navigation.search = 'tab=dashboard';
  useAuthStore.setState({ currentUserPubky: 'a'.repeat(52), session: mockSession(), restoreStatus: 'ready' });
  const { rerender, unmount } = render(<Hot />);
  expect(screen.getByRole('button', { name: 'Reach: Friends' })).toBeVisible();
  expect(screen.getByText('Six Arena cards')).toHaveAttribute('data-reach', 'friends');
  navigation.search = 'tab=dashboard&reach=all';
  rerender(<Hot />);
  expect(screen.getByRole('button', { name: 'Reach: Everyone' })).toBeVisible();
  expect(screen.getByText('Six Arena cards')).toHaveAttribute('data-reach', 'all');
  unmount();
  useAuthStore.setState({ currentUserPubky: null, session: null, sessionReference: null, restoreStatus: 'idle' });
  navigation.search = 'tab=dashboard';
  render(<Hot />);
  expect(screen.getByRole('button', { name: 'Reach: Everyone' })).toBeVisible();
  expect(screen.getByText('Six Arena cards')).toHaveAttribute('data-reach', 'all');
});

it.each(['idle', 'reauth-required', 'temporary-error'] as const)(
  'uses Everyone with a saved pubky and no usable account after %s',
  (restoreStatus) => {
    const savedPubky = 'a'.repeat(52);
    useAuthStore.setState({ currentUserPubky: savedPubky, session: null, sessionReference: null, restoreStatus });
    navigation.search = 'tab=dashboard';
    const { rerender } = render(<Hot />);
    expect(screen.getByRole('button', { name: 'Reach: Everyone' })).toBeVisible();
    expect(screen.getByText('Six Arena cards')).toHaveAttribute('data-reach', 'all');

    navigation.search = 'tab=dashboard&reach=friends';
    rerender(<Hot />);
    expect(screen.getByText('Six Arena cards')).toHaveAttribute('data-reach', 'all');
    expect(useAuthStore.getState().currentUserPubky).toBe(savedPubky);
  },
);
