import { afterEach, describe, expect, it, vi } from 'vitest';
import { NexusUserService } from '@/services/nexus/user/user';
import { GraphApplication } from './graph';

afterEach(() => vi.restoreAllMocks());

describe('visible friendships', () => {
  it('requires both directions and checks each unique pair once', async () => {
    const relationship = vi
      .spyOn(NexusUserService, 'relationship')
      .mockImplementation(async ({ user_id, viewer_id }) => ({
        following: user_id === 'alice',
        followed_by: viewer_id === 'bob',
      }));
    expect(await GraphApplication.fetchFriendships(['carol', 'bob', 'alice', 'alice'])).toEqual({
      pairs: [['alice', 'bob']],
      incomplete: false,
    });
    expect(relationship.mock.calls.map(([pair]) => pair)).toEqual([
      { user_id: 'alice', viewer_id: 'bob' },
      { user_id: 'alice', viewer_id: 'carol' },
      { user_id: 'bob', viewer_id: 'carol' },
    ]);
  });

  it('retains confirmed friendships and reports unavailable pairs', async () => {
    vi.spyOn(NexusUserService, 'relationship')
      .mockResolvedValueOnce({ following: true, followed_by: true })
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ following: false, followed_by: true });
    expect(await GraphApplication.fetchFriendships(['a', 'b', 'c'])).toEqual({
      pairs: [['a', 'b']],
      incomplete: true,
    });
  });

  it('bounds concurrent requests and does no IO for fewer than two people', async () => {
    let active = 0;
    let maximum = 0;
    const relationship = vi.spyOn(NexusUserService, 'relationship').mockImplementation(async () => {
      maximum = Math.max(maximum, ++active);
      await new Promise((resolve) => setTimeout(resolve, 1));
      active--;
      return { following: false, followed_by: false };
    });
    await GraphApplication.fetchFriendships(['a']);
    expect(relationship).not.toHaveBeenCalled();
    await GraphApplication.fetchFriendships(['a', 'b', 'c', 'd', 'e']);
    expect(relationship).toHaveBeenCalledTimes(10);
    expect(maximum).toBe(4);
  });

  it('stops starting more requests after leaving the view', async () => {
    const controller = new AbortController();
    const relationship = vi.spyOn(NexusUserService, 'relationship').mockImplementation(async () => {
      controller.abort();
      return { following: false, followed_by: false };
    });
    const result = await GraphApplication.fetchFriendships(['a', 'b', 'c', 'd', 'e'], controller.signal);
    expect(relationship).toHaveBeenCalledTimes(4);
    expect(result.incomplete).toBe(true);
  });
});
