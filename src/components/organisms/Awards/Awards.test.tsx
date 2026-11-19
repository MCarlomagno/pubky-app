import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/atoms/Tooltip/Tooltip';
import { ProfileAwardsPage } from '@/components/templates/Profile/Awards/ProfileAwardsPage';
import { getAwardsUrl } from '@/libs/arena/url';
import { type AwardSnapshot } from '@/libs/awards/awards';
import { AwardGivenDetails } from './AwardGivenDetails';
import { AwardNotifications } from './AwardNotifications';
import { AwardsContent } from './AwardsContent';
import { AwardsPage } from './AwardsPage';
import { AwardTrophy } from './AwardTrophy';
import { PostAwards } from './PostAwards';
import { ProfileAwards } from './ProfileAwards';
import { RecognizeForm } from './RecognizeForm';

const mocks = vi.hoisted(() => ({
  awards: vi.fn(),
  choose: vi.fn(),
  user: 'a'.repeat(52),
  push: vi.fn(),
  search: 'tab=awards',
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push }),
  useSearchParams: () => new URLSearchParams(mocks.search),
}));
vi.mock('@/hooks/useAwards/useAwards', () => ({ useAwards: mocks.awards }));
vi.mock('@/stores/auth/auth.store', () => ({
  useAuthStore: (selector: (s: { currentUserPubky: string }) => unknown) => selector({ currentUserPubky: mocks.user }),
}));
vi.mock('@/hooks/useUserProfile/useUserProfile', () => ({ useUserProfile: () => ({ profile: { name: 'Alex' } }) }));
vi.mock('@/hooks/useRequireAuth/useRequireAuth', () => ({ useRequireAuth: () => ({ requireAuth: vi.fn() }) }));
vi.mock('@/providers/ProfileProvider/ProfileProvider', () => ({ useProfileContext: () => ({ pubky: mocks.user }) }));
vi.mock('@/organisms/DialogNewPost/DialogNewPost', () => ({
  DialogNewPost: ({ open, onOpenChangeAction }: { open: boolean; onOpenChangeAction: (open: boolean) => void }) =>
    open ? (
      <div data-testid="new-post-dialog">
        <button type="button" onClick={() => onOpenChangeAction(false)}>
          Close new post
        </button>
      </div>
    ) : null,
}));
const state: AwardSnapshot = {
  awards: [
    {
      version: 1,
      id: 'award1',
      badge: 'made-it-click',
      source: 'user',
      method: 'user',
      issuer: 'b'.repeat(52),
      recipient: mocks.user,
      reason: 'Your example helped me understand.',
      issuedAt: 1700000000000,
      definitionVersion: 1,
    },
  ],
  issued: [],
  choices: {},
  worn: [],
  remaining: 1,
  resetsAt: 1,
  checkedAt: null,
  revision: 0,
};
beforeEach(() => {
  mocks.choose.mockReset();
  mocks.push.mockReset();
  mocks.search = 'tab=awards';
  mocks.awards.mockReturnValue({
    state: structuredClone(state),
    error: '',
    pending: false,
    busy: false,
    isOwn: true,
    dismissNotification: vi.fn(),
    markSeen: vi.fn(),
    choose: mocks.choose,
    canCheck: true,
    check: vi.fn(),
    refresh: vi.fn(),
  });
});
describe('awards UI', () => {
  it('shows a retry action when the collection cannot load', () => {
    const refresh = vi.fn();
    mocks.awards.mockReturnValue({ ...mocks.awards(), state: undefined, error: 'Unavailable', refresh });
    render(<AwardsContent open embedded user={mocks.user} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load awards.');
    expect(screen.queryByText('Your story starts with a contribution.')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('stops the recognition loading spinner on failure and allows a read retry', () => {
    const refresh = vi.fn();
    mocks.awards.mockReturnValue({ ...mocks.awards(), state: undefined, error: 'Unavailable', refresh });
    render(<RecognizeForm postId={`${'b'.repeat(52)}:post1`} onComplete={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load your award allowance.');
    expect(screen.getByRole('button', { name: 'Send Award' })).toHaveAttribute('aria-busy', 'false');
    expect(screen.getByRole('button', { name: 'Send Award' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('explains a queued recognition without allowing duplicate submission', () => {
    mocks.awards.mockReturnValue({ ...mocks.awards(), pending: true, error: 'Unavailable' });
    render(<RecognizeForm postId={`${'b'.repeat(52)}:post1`} onComplete={vi.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent('Your award is waiting to sync.');
    expect(screen.getByRole('button', { name: 'Send Award' })).toBeDisabled();
  });
  it('renders the embedded profile view without a dialog provider', () => {
    render(<AwardsContent open embedded user={mocks.user} />);
    expect(screen.queryByRole('heading', { name: 'Awards' })).not.toBeInTheDocument();
    expect(screen.queryByRole('radiogroup', { name: 'Awards view' })).not.toBeInTheDocument();
    expect(screen.queryByText('Achievements')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Catalyst' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Built on This' })).not.toBeInTheDocument();
    expect(screen.getByText('Recognition')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Made It Click' }));
    expect(screen.getByText('Your example helped me understand.')).toBeInTheDocument();
  });

  it('hides the recognition section when My awards is totally empty', () => {
    mocks.awards.mockReturnValue({ ...mocks.awards(), state: { ...structuredClone(state), awards: [] } });

    render(<AwardsContent open embedded user={mocks.user} />);

    expect(screen.getByText('Your story starts with a contribution.')).toBeInTheDocument();
    expect(screen.queryByText('Recognition')).not.toBeInTheDocument();
  });

  it('opens post creation from the empty My awards state', async () => {
    const onCreatePost = vi.fn();
    mocks.awards.mockReturnValue({ ...mocks.awards(), state: { ...structuredClone(state), awards: [] } });

    render(<AwardsContent open onCreatePost={onCreatePost} />);
    await userEvent.click(screen.getByRole('radio', { name: 'Earned' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create a post' }));

    expect(onCreatePost).toHaveBeenCalledOnce();
  });

  it('opens post creation from the Awards page', () => {
    mocks.awards.mockReturnValue({ ...mocks.awards(), state: { ...structuredClone(state), awards: [] } });

    mocks.search = 'tab=awards&awardsView=collection';
    render(<AwardsPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Create a post' }));

    expect(screen.getByTestId('new-post-dialog')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Awards' })).toBeInTheDocument();
  });

  it('lists given recognitions and remaining allowance without recipient controls', async () => {
    const snapshot = structuredClone(state);
    snapshot.issued = [{ ...snapshot.awards[0], id: 'given', issuer: mocks.user, recipient: 'b'.repeat(52) }];
    snapshot.remaining = 2;
    mocks.awards.mockReturnValue({ ...mocks.awards(), state: snapshot });
    render(<AwardsContent open />);
    await userEvent.click(screen.getByRole('radio', { name: 'Given' }));
    expect(screen.getByText('Hand out recognition awards by using the award button on posts.')).toBeInTheDocument();
    expect(screen.getByText('(2 remaining)').parentElement).toHaveTextContent(
      'You can give 3 awards each week (2 remaining).',
    );
    expect(screen.getByText('Given to Alex')).toBeInTheDocument();
    expect(screen.queryByLabelText('Given', { exact: true })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Made It Click' }));
    expect(screen.getByText('Awarded to')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Accept' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Wear' })).not.toBeInTheDocument();
  });

  it('folds the remaining allowance into the empty Given description', async () => {
    const snapshot = structuredClone(state);
    snapshot.remaining = 3;
    mocks.awards.mockReturnValue({ ...mocks.awards(), state: snapshot });

    render(<AwardsContent open />);
    await userEvent.click(screen.getByRole('radio', { name: 'Given' }));

    expect(screen.getByText('No recognitions awarded yet.')).toBeInTheDocument();
    expect(screen.getByText('No recognitions awarded yet.').parentElement).toHaveTextContent('(3 remaining)');
    expect(screen.getByRole('link', { name: 'Award posts in feed' })).toHaveAttribute('href', '/home');
  });

  it('distinguishes inline loading, failure, and empty awards', () => {
    mocks.awards.mockReturnValue({ ...mocks.awards(), state: undefined });
    const { rerender } = render(<PostAwards user={mocks.user} />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading awards');
    expect(screen.queryByText('No awards yet.')).not.toBeInTheDocument();
    mocks.awards.mockReturnValue({ ...mocks.awards(), error: 'Could not load awards.' });
    rerender(<PostAwards user={mocks.user} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load awards.');
    expect(screen.queryByText('No awards yet.')).not.toBeInTheDocument();
    mocks.awards.mockReturnValue({ ...mocks.awards(), error: '', state: { ...state, awards: [] } });
    rerender(<PostAwards user={mocks.user} />);
    expect(screen.getByText('No awards yet.')).toBeInTheDocument();
  });

  it.each(['', 'Could not load award.'])('keeps Given details back navigation available: %s', (error) => {
    mocks.awards.mockReturnValue({ ...mocks.awards(), state: undefined, error });
    const back = vi.fn();
    render(<AwardGivenDetails award={state.awards[0]} back={back} statusSummary={{ given: true }} />);
    expect(screen.getByRole(error ? 'alert' : 'status')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Given awards' }));
    expect(back).toHaveBeenCalledOnce();
  });

  it('hides the inline section when the post has no visible awards', () => {
    render(<PostAwards postId={mocks.user + ':post'} />);
    expect(screen.queryByRole('region', { name: 'Awards for this post' })).not.toBeInTheDocument();
  });
  it('shows only this post awards and opens the selected award details', () => {
    const snapshot = structuredClone(state);
    snapshot.awards[0].postId = mocks.user + ':post';
    snapshot.awards.push({ ...snapshot.awards[0], id: 'other', postId: mocks.user + ':other' });
    mocks.awards.mockReturnValue({ ...mocks.awards(), state: snapshot });
    render(<PostAwards postId={mocks.user + ':post'} />);
    expect(screen.getByRole('heading', { name: 'POST AWARDS' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Made It Click' })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Made It Click' }));
    expect(mocks.push).toHaveBeenCalledWith(
      getAwardsUrl({ user: mocks.user, postId: mocks.user + ':post', awardId: 'award1', showcase: true }),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows all seven designs with separate award-source labels', () => {
    render(<AwardsContent open />);
    expect(screen.getAllByRole('img')).toHaveLength(7);
    expect(screen.getByText('Achievements')).toBeInTheDocument();
    expect(screen.getByText('Recognition')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Contender' }));
    expect(screen.getByText('Create 3 original posts, write 3 replies, and apply 3 tags.')).toBeInTheDocument();
  });
  it('notifications offer details first, wear and hide for the exact receipt', () => {
    render(<AwardNotifications />);
    expect(screen.getByText('Alex')).toBeInTheDocument();
    expect(screen.getAllByRole('button').filter((button) => !button.getAttribute('aria-label'))[0]).toHaveTextContent(
      'Details',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Wear' }));
    expect(mocks.choose).toHaveBeenCalledWith(state.awards[0], 'wear');
    fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
    expect(mocks.choose).not.toHaveBeenCalledWith(state.awards[0], 'hide');
    expect(screen.getByText('Hide ‘Made It Click’?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(mocks.choose).not.toHaveBeenCalledWith(state.awards[0], 'hide');
    fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
    expect(mocks.choose).toHaveBeenCalledWith(state.awards[0], 'hide');
  });
  it('shows only chosen badges on the profile and opens details on tap', () => {
    mocks.awards.mockReturnValue({
      ...mocks.awards(),
      state: { ...state, choices: { award1: 'accepted' }, worn: ['award1'] },
    });
    render(
      <TooltipProvider>
        <ProfileAwards user={mocks.user} />
      </TooltipProvider>,
    );
    expect(screen.getAllByRole('img')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Made It Click, view award' }));
    expect(mocks.push).toHaveBeenCalledWith(getAwardsUrl({ user: mocks.user, awardId: 'award1' }));
  });
  it('visitors cannot accept, wear or dismiss someone else’s award', () => {
    mocks.awards.mockReturnValue({ ...mocks.awards(), isOwn: false });
    render(<AwardsContent open user="other" initialAward={state.awards[0]} />);
    expect(screen.queryByRole('button', { name: 'Wear' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Hide' })).not.toBeInTheDocument();
  });
});

describe('award trophies', () => {
  it('shows recognition on own posts and opens the linked receipt', () => {
    mocks.awards.mockReturnValue({
      ...mocks.awards(),
      state: { ...state, awards: [{ ...state.awards[0], postId: 'post1' }] },
    });
    render(<AwardTrophy user={mocks.user} postId="post1" />);
    fireEvent.click(screen.getByRole('button', { name: 'View recognition for this post' }));
    expect(mocks.push).toHaveBeenCalledWith(
      getAwardsUrl({ user: mocks.user, postId: 'post1', awardId: 'award1', showcase: true }),
    );
  });
  it('hides the trophy on posts without recognition', () => {
    render(<AwardTrophy user={mocks.user} postId="other-post" />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
  it('shows pending user awards during the demo', () => {
    render(<AwardTrophy user={mocks.user} />);
    expect(screen.getByRole('button', { name: 'View user awards' })).toBeInTheDocument();
  });
  it('shows accepted unworn awards in the user showcase, including for oneself', () => {
    mocks.awards.mockReturnValue({
      ...mocks.awards(),
      state: {
        ...state,
        awards: [...state.awards, { ...state.awards[0], id: 'pending', badge: 'explorer' }],
        choices: { award1: 'accepted' },
        worn: [],
      },
    });
    render(<AwardTrophy user={mocks.user} />);
    fireEvent.click(screen.getByRole('button', { name: 'View user awards' }));
    expect(mocks.push).toHaveBeenCalledWith(getAwardsUrl({ user: mocks.user, showcase: true }));
  });
});

it('shows the optional link input when Built on This is selected', () => {
  render(<RecognizeForm onComplete={() => {}} postId={`${'b'.repeat(52)}:post1`} />, {
    wrapper: TooltipProvider,
  });
  expect(screen.queryByLabelText('Link (optional)')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('radio', { name: 'Built on This' }));
  expect(screen.getByLabelText('Link (optional)')).toBeVisible();
  fireEvent.click(screen.getByRole('radio', { name: 'Good Sport' }));
  expect(screen.queryByLabelText('Link (optional)')).not.toBeInTheDocument();
});

it('shows hidden awards only in the owner collection and restores without wearing', () => {
  mocks.awards.mockReturnValue({
    ...mocks.awards(),
    state: { ...state, choices: { award1: 'hidden' }, seen: ['award1'] },
  });
  render(<AwardsContent open embedded user={mocks.user} />);
  expect(screen.getByText('HIDDEN')).toBeInTheDocument();
  expect(screen.getByLabelText('Hidden')).toHaveClass('text-destructive');
  expect(screen.getByLabelText('Hidden')).toHaveTextContent('Hidden');
  expect(screen.getByLabelText('Not wearing').nextElementSibling).toBe(screen.getByLabelText('Hidden'));
  expect(screen.getByRole('img', { name: 'Made It Click' })).toHaveClass('opacity-50');
  fireEvent.click(screen.getByRole('button', { name: 'Made It Click' }));
  expect(screen.getByRole('img', { name: 'Made It Click' })).toHaveClass('opacity-50');
  expect(screen.queryByRole('button', { name: 'Wear' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Show in awards' }));
  expect(mocks.choose).toHaveBeenCalledWith(state.awards[0], 'show');
});
it('excludes hidden awards from visitor collections and notifications', () => {
  mocks.awards.mockReturnValue({ ...mocks.awards(), isOwn: false, state: { ...state, choices: { award1: 'hidden' } } });
  render(<AwardsContent open embedded user="other" />);
  render(<AwardNotifications />);
  expect(screen.queryByText('HIDDEN')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Made It Click' })).not.toBeInTheDocument();
  expect(screen.queryByRole('region', { name: 'Award notifications' })).not.toBeInTheDocument();
});
it('keeps viewed notifications visible with no New label or acceptance action', () => {
  mocks.awards.mockReturnValue({ ...mocks.awards(), state: { ...state, seen: ['award1'] } });
  render(<AwardNotifications />);
  expect(screen.getByText(/You received/)).toBeInTheDocument();
  expect(screen.queryByText('New')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Accept' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Hide' })).toBeInTheDocument();
});

it('closes the notification independently of collection visibility and wearing', () => {
  render(<AwardNotifications />);
  fireEvent.click(screen.getByRole('button', { name: 'Close Made It Click notification' }));
  expect(mocks.awards().dismissNotification).toHaveBeenCalledWith(state.awards[0]);
  expect(mocks.choose).not.toHaveBeenCalled();
});
it('does not render notifications closed on another visit', () => {
  mocks.awards.mockReturnValue({ ...mocks.awards(), state: { ...state, dismissedNotifications: ['award1'] } });
  render(<AwardNotifications />);
  expect(screen.queryByRole('region', { name: 'Award notifications' })).not.toBeInTheDocument();
});

it.each([
  ['wear', 'Wear', []],
  ['remove', 'Unwear', ['award1']],
  ['hide', 'Hide', []],
] as const)('shows a trailing spinner only on the saving %s action', (action, label, worn) => {
  mocks.awards.mockReturnValue({
    ...mocks.awards(),
    state: { ...state, worn: [...worn] },
    busy: true,
    choiceLoading: { id: 'award1', action },
  });
  render(<AwardNotifications />);
  const button = screen.getByRole('button', { name: label });
  expect(button).toBeDisabled();
  expect(button).toHaveAttribute('aria-busy', 'true');
  expect(button.lastElementChild).toHaveClass('animate-spin');
  expect(document.querySelectorAll('svg.animate-spin')).toHaveLength(1);
});

it('resets profile award details when Awards navigation is selected again', () => {
  render(<ProfileAwardsPage />);
  fireEvent.click(screen.getByRole('button', { name: 'Made It Click' }));
  expect(screen.getByRole('button', { name: 'Earned awards' })).toBeInTheDocument();
  fireEvent(window, new Event('profile-awards-overview'));
  expect(screen.queryByRole('button', { name: 'Earned awards' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Made It Click' })).toBeInTheDocument();
});
it('shows a checkmark indicator for a visible, seen, unworn award', () => {
  mocks.awards.mockReturnValue({ ...mocks.awards(), state: { ...state, seen: ['award1'] } });
  render(<AwardsContent open embedded user={mocks.user} />);
  expect(screen.getByLabelText('Earned')).toBeInTheDocument();
});

it('shows received, wearing and given rows in order in All', () => {
  const snapshot = structuredClone(state);
  snapshot.awards.push({ ...snapshot.awards[0], id: 'worn-award' });
  snapshot.worn = ['worn-award'];
  snapshot.issued = [{ ...snapshot.awards[0], id: 'given', issuer: mocks.user, recipient: 'b'.repeat(52) }];
  mocks.awards.mockReturnValue({ ...mocks.awards(), state: snapshot });
  render(<AwardsContent open />);

  const card = within(screen.getByRole('button', { name: 'Made It Click' }));
  const check = card.getByLabelText('Earned');
  const wearing = card.getByLabelText('Wearing');
  const given = card.getByLabelText('Given');
  expect(check.parentElement?.firstElementChild).toBe(check);
  expect(check.nextElementSibling).toBe(wearing);
  expect(wearing.nextElementSibling).toBe(given);
  expect(check).toHaveTextContent('Earned');
  expect(wearing).toHaveTextContent('Wearing');
  expect(given).toHaveTextContent('Given');
  fireEvent.click(screen.getByRole('button', { name: 'Made It Click' }));
  expect(screen.getByText('Earned')).toHaveClass('text-brand');
  expect(screen.getByText('Wearing')).toHaveClass('text-brand');
  expect(screen.getByText('Given')).toHaveClass('text-brand');
  expect(screen.queryByText('Status')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Hide' })).toHaveAttribute('data-variant', 'outline');
});

it('shows received and given status together for an issued award', () => {
  const snapshot = structuredClone(state);
  snapshot.issued = [{ ...snapshot.awards[0], id: 'given', issuer: mocks.user, recipient: 'b'.repeat(52) }];
  mocks.awards.mockReturnValue({ ...mocks.awards(), state: snapshot });
  mocks.search = 'tab=awards&awardsView=awarded';
  render(<AwardsPage />);

  const card = within(screen.getByRole('button', { name: 'Made It Click' }));
  expect(card.getByLabelText('Given to Alex')).toBeInTheDocument();
  expect(card.getByLabelText('Earned')).toHaveClass('text-brand');
  expect(card.getByText('Not wearing')).toHaveClass('text-input');
});

it('shows a signed-out Given empty state instead of loading indefinitely', async () => {
  const user = mocks.user;
  mocks.user = '';
  mocks.awards.mockReturnValue({ ...mocks.awards(), state: undefined, isOwn: false });
  try {
    render(<AwardsContent open />);
    await userEvent.click(screen.getByRole('radio', { name: 'Given' }));
    expect(screen.getByText('Recognize a contribution that mattered to you.')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Give awards' })).toBeInTheDocument();
    expect(
      screen.queryByText(
        'Hand out recognition awards by using the award button on posts. You can give 3 awards each week.',
      ),
    ).not.toBeInTheDocument();
  } finally {
    mocks.user = user;
  }
});

describe('Awards page navigation', () => {
  it('switches the view pill with clicks and keyboard while preserving URL navigation', async () => {
    const target = document.createElement('div');
    document.body.appendChild(target);
    const { rerender, unmount } = render(<AwardsPage controlsTarget={target} />);
    try {
      const group = within(target).getByRole('radiogroup', { name: 'Awards view' });
      expect(within(group).getAllByRole('radio')).toHaveLength(3);
      expect(within(group).getByRole('radio', { name: 'All' })).toHaveAttribute('aria-checked', 'true');
      for (const [value, label, icon] of [
        ['collection', 'Earned', 'check'],
        ['awarded', 'Given', 'gift'],
        ['all', 'All', 'trophy'],
      ]) {
        const option = within(target).getByRole('radio', { name: label });
        expect(option.querySelector(`.lucide-${icon}`)).toBeInTheDocument();
        await userEvent.click(option);
        expect(mocks.push).toHaveBeenLastCalledWith(`/arena?tab=awards&awardsView=${value}`);
        mocks.search = `tab=awards&awardsView=${value}`;
        rerender(<AwardsPage controlsTarget={target} />);
        expect(within(target).getByRole('radio', { name: label })).toHaveAttribute('aria-checked', 'true');
      }
      mocks.push.mockClear();
      await userEvent.click(within(target).getByRole('radio', { name: 'All' }));
      expect(mocks.push).not.toHaveBeenCalled();
      await userEvent.keyboard('{ArrowRight} ');
      expect(within(target).getByRole('radio', { name: 'Earned' })).toHaveFocus();
      expect(mocks.push).toHaveBeenLastCalledWith('/arena?tab=awards&awardsView=collection');
    } finally {
      unmount();
      target.remove();
    }
  });

  it('opens details in the page and restores the gallery from the URL', () => {
    mocks.search = 'tab=awards&awardsView=collection';
    const { rerender } = render(<AwardsPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Made It Click' }));
    expect(mocks.push).toHaveBeenCalledWith('/arena?tab=awards&awardsView=collection&award=award1');
    mocks.search += '&award=award1';
    rerender(<AwardsPage />);
    expect(screen.getByText(state.awards[0].reason)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Earned awards' }));
    expect(mocks.push).toHaveBeenLastCalledWith('/arena?tab=awards&awardsView=collection');
    mocks.search = 'tab=awards&awardsView=collection';
    rerender(<AwardsPage />);
    expect(screen.getByRole('button', { name: 'Made It Click' })).toBeInTheDocument();
    expect(screen.queryByText(state.awards[0].reason)).not.toBeInTheDocument();
  });

  it('rejects invalid award owners and post links', () => {
    mocks.search = 'tab=awards&awardUser=invalid';
    const { rerender } = render(<AwardsPage />);
    expect(screen.getByRole('alert')).toHaveTextContent('This award link isn’t valid.');
    expect(mocks.awards).toHaveBeenLastCalledWith(undefined, true);
    mocks.search = 'tab=awards&recognize=invalid';
    rerender(<AwardsPage />);
    expect(screen.getByRole('alert')).toHaveTextContent('This award link isn’t valid.');
    expect(screen.queryByRole('button', { name: 'Send Award' })).not.toBeInTheDocument();
  });

  it('does not reveal hidden receipts through a showcase URL', () => {
    mocks.awards.mockReturnValue({ ...mocks.awards(), state: { ...state, choices: { award1: 'hidden' } } });
    mocks.search = 'tab=awards&showcase=true&award=award1';
    render(<AwardsPage />);
    expect(screen.getByRole('status')).toHaveTextContent('Award unavailable.');
    expect(screen.queryByText(state.awards[0].reason)).not.toBeInTheDocument();
  });

  it('opens recognition in a dialog and clears its URL selection on close', () => {
    mocks.search = `tab=awards&recognize=${'b'.repeat(52)}%3Apost1`;
    render(<AwardsPage />, { wrapper: TooltipProvider });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send Award' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(mocks.push).toHaveBeenLastCalledWith('/arena?tab=awards');
  });
});

it('shows Catalyst progress for distinct people replying, with one of five at 20 percent', () => {
  mocks.awards.mockReturnValue({
    ...mocks.awards(),
    state: {
      ...state,
      progress: { contender: { posts: 1, replies: 2, tags: 3 }, 'conversation-starter': 1, explorer: 2 },
    },
  });
  render(<AwardsContent open />);
  fireEvent.click(screen.getByRole('button', { name: 'Catalyst' }));
  expect(screen.getByRole('progressbar', { name: 'People who replied' })).toHaveAttribute('aria-valuenow', '20');
  expect(screen.getByText('1 of 5')).toBeInTheDocument();
});
it('keeps each Contender requirement separate and uses checked Explorer conversations', () => {
  mocks.awards.mockReturnValue({
    ...mocks.awards(),
    state: {
      ...state,
      progress: { contender: { posts: 1, replies: 2, tags: 3 }, 'conversation-starter': 1, explorer: 2 },
    },
  });
  render(<AwardsContent open />);
  fireEvent.click(screen.getByRole('button', { name: 'Contender' }));
  expect(screen.getByRole('progressbar', { name: 'Original posts' })).toHaveAttribute('aria-valuetext', '1 of 3');
  expect(screen.getByRole('progressbar', { name: 'Replies' })).toHaveAttribute('aria-valuetext', '2 of 3');
  expect(screen.getByRole('progressbar', { name: 'Tags applied' })).toHaveAttribute('aria-valuenow', '100');
  fireEvent.click(screen.getByRole('button', { name: 'All awards' }));
  fireEvent.click(screen.getByRole('button', { name: 'Explorer' }));
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40');
});
it('does not display invented zero progress before an activity check', () => {
  render(<AwardsContent open />);
  fireEvent.click(screen.getByRole('button', { name: 'Catalyst' }));
  expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Check progress' }));
  expect(mocks.awards().check).toHaveBeenCalledOnce();
});
it('shows recognition status rows below the description without activity progress', () => {
  render(<AwardsContent open />);
  fireEvent.click(screen.getByRole('button', { name: 'Built on This' }));
  expect(screen.getByText('Not earned yet')).toHaveClass('text-input');
  expect(screen.getByText('Not wearing')).toHaveClass('text-input');
  expect(screen.getByText('Not given')).toHaveClass('text-input');
  expect(screen.queryByText('Status')).not.toBeInTheDocument();
  expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Check progress' })).not.toBeInTheDocument();
});
it('uses muted Earned and Wearing rows for achievements without a Given row', () => {
  render(<AwardsContent open />);
  const card = within(screen.getByRole('button', { name: 'Catalyst' }));
  expect(card.getByText('Not earned yet')).toHaveClass('text-input');
  expect(card.getByText('Not wearing')).toHaveClass('text-input');
  expect(card.queryByText('Given')).not.toBeInTheDocument();
});
