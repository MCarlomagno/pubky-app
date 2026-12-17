import { fireEvent, render, screen, within } from '@testing-library/react';
import * as intl from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrizeChallenge, PrizeResult } from '@/libs/arena/prizes';
import { useAuthStore } from '@/stores/auth/auth.store';
import { ArenaPrizeBanner, ArenaPrizes } from './ArenaPrizes';

const content = vi.hoisted(() => ({
  current: null as PrizeChallenge | null,
  results: [] as PrizeResult[],
  blurred: false,
}));

vi.mock('@/libs/arena/prizes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/arena/prizes')>()),
  get monthlyPrize() {
    return content.current;
  },
  get pastWinners() {
    return content.results;
  },
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({}), usePathname: () => '/arena' }));
vi.mock('@/hooks/useUserProfile/useUserProfile', () => ({ useUserProfile: () => ({ profile: null }) }));
vi.mock('@/hooks/usePostDetails/usePostDetails', () => ({
  usePostDetails: () => ({
    postDetails: { kind: 'image', attachments: ['photo.jpg'], is_blurred: content.blurred },
  }),
}));
vi.mock('./useArenaPostImages', () => ({
  useArenaPostImages: (posts: { id: string }[]) => new Map(posts.map(({ id }) => [id, { src: '/photo.jpg' }])),
}));
vi.mock('@/organisms/DialogNewPost/DialogNewPost', () => ({ DialogNewPost: () => <div role="dialog" /> }));

describe('Arena Challenges', () => {
  beforeEach(() => {
    content.current = {
      tag: 'music',
      startsAt: '2027-01-01T00:00:00Z',
      endsAt: '2027-01-31T18:00:00Z',
      amount: 25000,
      brief: {
        title: 'What makes a song stick?',
        description: 'Explain with a song you love.',
        eligibility: 'Free to enter. Adults only.',
        judging: 'Clarity and originality',
        sponsor: 'Example Studio',
        rulesUrl: 'https://example.org/rules',
      },
    };
    content.results = [];
    content.blurred = false;
    vi.spyOn(intl, 'useNow').mockReturnValue(new Date('2027-01-15T12:00:00Z'));
    useAuthStore.setState({
      currentUserPubky: null,
      session: null,
      sessionReference: null,
      restoreStatus: 'idle',
      hasHydrated: true,
      showSignInDialog: false,
    });
  });

  it('shows the same brief in both places and asks guests to sign in only when they try to post', () => {
    render(
      <>
        <ArenaPrizeBanner href="/arena?tab=challenges" />
        <ArenaPrizes />
      </>,
    );
    expect(screen.getAllByText('What makes a song stick?')).toHaveLength(2);
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    expect(screen.getByText('₿25,000')).toBeInTheDocument();
    expect(screen.getByText(/Sponsored by Example Studio/)).toBeInTheDocument();
    expect(screen.getByText('Free to enter. Adults only.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Eligibility and rules' })).toHaveAttribute(
      'href',
      'https://example.org/rules',
    );
    expect(screen.getByText(/eligible public posts tagged #music/)).toBeInTheDocument();
    expect(useAuthStore.getState().showSignInDialog).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Contribute' }));
    expect(useAuthStore.getState().showSignInDialog).toBe(true);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it.each([
    ['2026-12-31T23:59:59Z', 'Coming up'],
    ['2027-01-31T18:00:00Z', 'Under review'],
  ])('keeps the topic browsable outside the challenge at %s', (instant, status) => {
    vi.mocked(intl.useNow).mockReturnValue(new Date(instant));
    render(<ArenaPrizes />);
    expect(screen.getByText(status)).toBeInTheDocument();
    expect(screen.getByText(status === 'Coming up' ? /at 00:00 UTC/ : /at 18:00 UTC/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Contribute' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Explore contributions' })).toHaveAttribute(
      'href',
      expect.stringContaining('tag=music'),
    );
  });

  it('shows past winners, weighted criteria and native tags in an empty preview', () => {
    content.current!.brief = null;
    render(
      <>
        <ArenaPrizeBanner href="/arena?tab=challenges" />
        <ArenaPrizes />
      </>,
    );
    expect(screen.getByRole('heading', { name: 'January challenge' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /January challenge/ })).toHaveAttribute('href', '/arena?tab=challenges');
    expect(screen.queryByText('View challenge')).not.toBeInTheDocument();
    expect(screen.queryByText(/Preview/i)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Past winners' })).toBeInTheDocument();
    expect(screen.queryByText('Sample results')).not.toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    const archive = within(screen.getByRole('list'));
    expect(archive.getAllByTestId('user-avatar')).toHaveLength(3);
    const [nov, oct, sep] = archive.getAllByRole('listitem');
    expect(nov).toHaveTextContent('Nov 2026');
    expect(nov).toHaveTextContent('Corey introduced his Lightning-first Bitcoin wallet');
    expect(within(nov).getByRole('link', { name: 'bitcoin' })).toHaveAttribute('href', '/search?tags=bitcoin');
    expect(within(nov).getByRole('link', { name: /Corey Phillips/ })).toHaveAttribute(
      'href',
      '/profile/q9x5sfjbpajdebk45b9jashgb86iem7rnwpmu16px3ens63xzwro',
    );
    const walletLink = within(nov).getByRole('link', { name: 'Pubky Wallet' });
    expect(within(walletLink).queryByRole('img')).not.toBeInTheDocument();
    expect(walletLink).toHaveAttribute(
      'href',
      '/post/q9x5sfjbpajdebk45b9jashgb86iem7rnwpmu16px3ens63xzwro/00361E60MAKK0',
    );
    expect(oct).toHaveTextContent('Oct 2026');
    expect(oct).toHaveTextContent('₿75,000');
    expect(within(oct).getByRole('link', { name: 'pubkygram' })).toHaveAttribute('href', '/search?tags=pubkygram');
    const photoUrl = '/post/59w4pmgjze54dd4iim7ahd6wx8q33gnqj5kk4k4uuudt46idy5by/0035XK2E8RZZ0';
    const photoLink = within(oct).getByRole('link', { name: 'Can you feel the cold?' });
    expect(photoLink).toHaveAttribute('href', photoUrl);
    expect(photoLink).toHaveTextContent('The frost looks so crisp');
    expect(within(photoLink).getByRole('img', { name: /frost-covered field/ })).toBeInTheDocument();
    expect(sep).toHaveTextContent('Sep 2026');
    expect(sep).toHaveTextContent('₿25,000');
    expect(within(sep).getByRole('img', { name: /Cloudky cover/ })).toBeInTheDocument();
    expect(within(sep).getByRole('link', { name: 'pubky' })).toHaveAttribute('href', '/search?tags=pubky');
    expect(within(sep).getByRole('link', { name: /Cloudky, a Pubky homeserver/ })).toHaveAttribute(
      'href',
      '/post/w3ase343kdnbtp4y3x69qd1qyt8peyrdtkhf671ujucc9i8fge6y/0035NP925DNX0',
    );
    expect(screen.getAllByRole('definition').map((item) => item.textContent)).toEqual(['40%', '30%', '30%']);
    const explore = screen.getByRole('link', { name: 'Explore contributions' });
    expect(within(explore).queryByTestId('tag-name')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'music' })).toHaveAttribute('href', explore.getAttribute('href'));
    expect(screen.getByText('Closes Jan 31, 2027 at 18:00 UTC')).toBeInTheDocument();
  });

  it('withholds the archive thumbnails for blurred posts', () => {
    content.current!.brief = null;
    content.blurred = true;
    render(<ArenaPrizes />);
    expect(screen.queryByRole('img', { name: /frost-covered field|Cloudky cover/ })).not.toBeInTheDocument();
  });

  it('never mixes sample results with a published archive', () => {
    content.current!.brief = null;
    content.results = [
      {
        month: '2026-07',
        tag: 'history',
        amount: 12000,
        winner: { name: 'Alba', postId: 'alba:123', title: 'The old town', reason: 'Great storytelling.' },
      },
    ];
    render(<ArenaPrizes />);
    expect(screen.queryByText('Pubky Wallet')).not.toBeInTheDocument();
    expect(screen.getByText('₿12,000')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });

  it('links the winner profile and winning post separately between rounds', () => {
    content.current = null;
    content.results = [
      {
        month: '2026-11',
        tag: 'art',
        amount: 30000,
        winner: { name: 'Alice', postId: 'alice:123', title: 'Sunset', reason: 'A vivid use of colour.' },
      },
    ];
    render(
      <>
        <ArenaPrizeBanner href="/arena?tab=challenges" />
        <ArenaPrizes />
      </>,
    );
    expect(screen.getByText('₿30,000')).toBeInTheDocument();
    expect(screen.getByText('A vivid use of colour.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Alice/ })).toHaveAttribute('href', '/profile/alice');
    expect(screen.getByRole('link', { name: 'Sunset' })).toHaveAttribute('href', '/post/alice/123');
  });
});
