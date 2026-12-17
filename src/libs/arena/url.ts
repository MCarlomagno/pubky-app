import { APP_ROUTES } from '@/app/routes';
import type { ArenaHistoryState } from '@/hooks/useArenaHistory/useArenaHistory.types';

const ARENA_QUERY_PARAMS = ['view', 'ranking', 'content', 'reach', 'timeframe', 'tag'] as const;

export type ArenaTab = 'dashboard' | 'arena' | 'graph' | 'awards' | 'challenges';

export function getArenaTab(params: Pick<URLSearchParams, 'get' | 'has'>): ArenaTab {
  const tab = params.get('tab');
  if (tab === 'prizes') return 'challenges';
  if (tab === 'dashboard' || tab === 'arena' || tab === 'graph' || tab === 'awards' || tab === 'challenges') return tab;
  if (params.get('view') === 'graph') return 'graph';
  return hasArenaFilters(params) ? 'arena' : 'dashboard';
}

/** Keep exploration filters shared between Arena and Graph. Old Cards links open Arena. */
export function getArenaTabUrl(tab: ArenaTab, current: Pick<URLSearchParams, 'get'>) {
  const params = new URLSearchParams();
  for (const key of ARENA_QUERY_PARAMS) {
    const value = current.get(key);
    if (value !== null) params.set(key, value);
  }
  if (tab === 'arena' || tab === 'graph') params.set('view', tab);
  if (tab !== 'dashboard' || params.size) params.set('tab', tab);
  return `${APP_ROUTES.ARENA}${params.size ? `?${params}` : ''}`;
}

export function getAwardsUrl({
  user,
  postId,
  awardId,
  recognizePostId,
  showcase,
}: {
  user?: string;
  postId?: string;
  awardId?: string;
  recognizePostId?: string;
  showcase?: boolean;
} = {}) {
  const params = new URLSearchParams({ tab: 'awards' });
  if (user) params.set('awardUser', user);
  if (showcase) params.set('showcase', 'true');
  if (postId) params.set('awardPost', postId);
  if (awardId) params.set('award', awardId);
  if (recognizePostId) params.set('recognize', recognizePostId);
  return `${APP_ROUTES.ARENA}?${params}`;
}

export function hasArenaFilters(params: Pick<URLSearchParams, 'has'>) {
  return ARENA_QUERY_PARAMS.some((key) => params.has(key));
}

export function getArenaUrl(state: ArenaHistoryState) {
  const view = state.view === 'graph' ? 'graph' : 'arena';
  const params = new URLSearchParams({
    view,
    ranking: state.metric,
    content: state.content,
    reach: state.reach,
    timeframe: state.timeframe,
  });
  if (state.topic !== undefined) params.set('tag', state.topic ?? '');
  return `${APP_ROUTES.ARENA}?${params}`;
}
