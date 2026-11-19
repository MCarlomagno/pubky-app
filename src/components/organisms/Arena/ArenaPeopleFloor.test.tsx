import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/atoms/Tooltip/Tooltip';
import type { useUserInfoPopoverData } from '@/hooks/useUserInfoPopoverData/useUserInfoPopoverData';
import { ArenaPeopleFloor } from './ArenaPeopleFloor';

const mocks = vi.hoisted(() => ({
  profile: vi.fn<typeof useUserInfoPopoverData>(),
  follow: vi.fn(),
  navigate: vi.fn(),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.navigate }),
  usePathname: () => '/arena',
}));
vi.mock('@/hooks/useAwards/useAwards', () => ({ useAwards: () => ({ state: null }) }));
vi.mock('@/hooks/useUserInfoPopoverData/useUserInfoPopoverData', () => ({
  useUserInfoPopoverData: mocks.profile,
}));
vi.mock('@/hooks/useFollowUser/useFollowUser', () => ({
  useFollowUser: () => ({ toggleFollow: mocks.follow, isUserLoading: () => false }),
}));

const person = {
  id: 'a'.repeat(52),
  name: 'Alice Example',
  avatarUrl: null,
  image: null,
  bio: '',
  status: null,
};

describe('Arena people profile preview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.profile.mockReturnValue({
      isCurrentUser: false,
      isLoading: false,
      profileBio: 'Exploring new ideas.',
      profileAvatarUrl: undefined,
      followers: [],
      following: [],
      followersCount: 8,
      followingCount: 17,
      statsFollowers: 8,
      statsFollowing: 17,
      isFollowing: false,
      isFollowingStatusLoading: false,
    });
  });

  it.each([false, true])(
    'opens the platform preview on demand and preserves post actions (list: %s)',
    async (isList) => {
      const user = userEvent.setup();
      const onSelect = vi.fn();
      const onExpand = vi.fn();
      render(
        <TooltipProvider>
          <ArenaPeopleFloor users={[person]} metric="popular" isList={isList} onSelect={onSelect} onExpand={onExpand} />
        </TooltipProvider>,
      );

      const trigger = screen.getByRole('button', { name: "View Alice Example's profile" });
      expect(mocks.profile).not.toHaveBeenCalled();
      act(() => trigger.focus());
      await user.keyboard('{Enter}');
      const preview = await screen.findByRole('dialog');
      expect(within(preview).getByText('Exploring new ideas.')).toBeInTheDocument();
      expect(mocks.profile).toHaveBeenCalledWith(person.id);
      expect(onSelect).not.toHaveBeenCalled();
      expect(mocks.navigate).not.toHaveBeenCalled();
      await user.click(within(preview).getByRole('button', { name: 'Follow' }));
      expect(mocks.follow).toHaveBeenCalledWith(person.id, false);
      expect(onExpand).not.toHaveBeenCalled();

      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(trigger).toHaveFocus();
      await user.click(screen.getByRole('button', { name: /Rank 1, Alice Example/ }));
      expect(onSelect).toHaveBeenCalledWith(person.id);
      const openPost = screen.getByRole('button', { name: 'Open most popular post by Alice Example' });
      await user.click(openPost);
      expect(onExpand).toHaveBeenCalledWith(person.id, openPost);
    },
  );
});
