import { describe, expect, it } from 'vitest';
import { getArenaTab, getArenaTabUrl, getAwardsUrl } from './url';

describe('Arena tab links', () => {
  it.each([
    ['', 'dashboard'],
    ['view=list', 'arena'],
    ['view=graph', 'graph'],
    ['tab=graph', 'graph'],
    ['tab=arena&view=graph', 'arena'],
    ['tag=', 'arena'],
    ['tab=dashboard&view=list', 'dashboard'],
    ['tab=awards&view=arena', 'awards'],
    ['tab=challenges&tag=bitcoin&view=graph', 'challenges'],
    ['tab=prizes&tag=bitcoin&view=graph', 'challenges'],
    ['tab=arena', 'arena'],
    ['tab=unknown', 'dashboard'],
  ])('resolves %s to %s', (query, expected) => {
    expect(getArenaTab(new URLSearchParams(query))).toBe(expected);
  });

  it('keeps Arena configuration but clears award details when switching tabs', () => {
    const current = new URLSearchParams('tab=awards&view=list&ranking=popular&tag=&award=abc&recognize=post');
    expect(getArenaTabUrl('dashboard', current)).toBe('/arena?view=list&ranking=popular&tag=&tab=dashboard');
    expect(getArenaTabUrl('arena', current)).toBe('/arena?view=arena&ranking=popular&tag=&tab=arena');
    expect(getArenaTabUrl('dashboard', new URLSearchParams())).toBe('/arena');
  });

  it('encodes award and recognition links', () => {
    expect(getAwardsUrl({ user: 'user', postId: 'user:post', awardId: 'a/b' })).toBe(
      '/arena?tab=awards&awardUser=user&awardPost=user%3Apost&award=a%2Fb',
    );
    expect(getAwardsUrl({ recognizePostId: 'user:post' })).toBe('/arena?tab=awards&recognize=user%3Apost');
  });
});
