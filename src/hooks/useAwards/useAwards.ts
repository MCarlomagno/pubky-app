'use client';
import { useEffect, useRef, useState } from 'react';
import { AwardController } from '@/controllers/award/award';
import { AwardCoordinator, type AwardView } from '@/coordinators/awards/awards';
import { useRequireAuth } from '@/hooks/useRequireAuth/useRequireAuth';
import {
  AWARD_CHECK_INTERVAL_MS,
  type AwardCommand,
  type AwardReceipt,
  type AwardSnapshot,
  pubkySchema,
} from '@/libs/awards/awards';
import { isAwardNew } from '@/libs/awards/visibility';
import { toast } from '@/molecules/Toaster/toast';
import { useAuthStore } from '@/stores/auth/auth.store';

export function useAwards(user?: string, enabled = true, autoCheck = false) {
  const currentUser = useAuthStore((state) => state.currentUserPubky);
  const session = useAuthStore((state) => state.session);
  const restoreStatus = useAuthStore((state) => state.restoreStatus);
  const isLoggingOut = useAuthStore((state) => state.isLoggingOut);
  const { waitForAuth } = useRequireAuth(enabled && user === currentUser);
  const [result, setResult] = useState<{ user: string; view: AwardView }>();
  const [choiceLoading, setChoiceLoading] = useState<{ id: string; action: string }>();
  const lock = useRef(false);
  const view = result?.user === user ? result?.view : undefined;
  const state = view?.state;
  const busy = view?.busy ?? false;
  const pending = view?.pending ?? false;
  const now = view?.now ?? 0;
  const error = view?.error ?? '';
  useEffect(() => {
    if (!user || !enabled || !pubkySchema.safeParse(user).success) return;
    return AwardCoordinator.forUser(user).subscribe((view) => setResult({ user, view }), autoCheck);
  }, [user, currentUser, session, restoreStatus, isLoggingOut, enabled, autoCheck]);
  async function run(action: () => Promise<AwardSnapshot>, silent = false) {
    const auth = useAuthStore.getState();
    if (silent && (!auth.session || auth.restoreStatus !== 'ready' || auth.isLoggingOut)) return false;
    if (!user || user !== auth.currentUserPubky || lock.current || AwardCoordinator.isBusy(user)) return false;
    lock.current = true;
    try {
      if (!(await waitForAuth())) return false;
      const currentAuth = useAuthStore.getState();
      if (
        currentAuth.currentUserPubky !== user ||
        !currentAuth.session ||
        currentAuth.restoreStatus !== 'ready' ||
        currentAuth.isLoggingOut ||
        AwardCoordinator.isBusy(user)
      )
        return false;
      await AwardCoordinator.forUser(user).run(action);
      return true;
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not save this award.';
      setResult((previous) =>
        previous?.user === user ? { ...previous, view: { ...previous.view, error: message } } : previous,
      );
      const queued = await AwardController.pending(user).catch(() => undefined);
      if (!silent && !queued) toast({ variant: 'error', description: message });
      return false;
    } finally {
      lock.current = false;
    }
  }
  async function commit(command: AwardCommand) {
    if (!user || pending) return false;
    return run(() => AwardController.commitCreate(user, command));
  }
  async function choose(award: AwardReceipt, action: 'show' | 'wear' | 'hide' | 'remove') {
    if (!state || !user) return false;
    let worn = state.worn.filter((id) => id !== award.id);
    if (action === 'wear') {
      worn = worn.filter((id) => state.awards.find((a) => a.id === id)?.badge !== award.badge);
      if (worn.length >= 3) {
        toast({ description: 'Remove a worn badge first. You can wear up to three.' });
        return false;
      }
      worn.push(award.id);
    }
    if (action === 'show') worn = state.worn;
    if (busy || pending || lock.current) return false;
    setChoiceLoading({ id: award.id, action });
    try {
      return await commit({
        version: 1,
        id: crypto.randomUUID(),
        createdAt: Date.now(),
        action: 'choose',
        revision: state.revision,
        awardId: award.id,
        status: action === 'hide' ? 'hidden' : 'visible',
        worn,
      });
    } finally {
      setChoiceLoading(undefined);
    }
  }
  return {
    state,
    dismissNotification: (award: AwardReceipt) =>
      commit({
        version: 1,
        id: crypto.randomUUID(),
        createdAt: Date.now(),
        action: 'dismiss-notification',
        awardId: award.id,
      }),
    markSeen: async (ids: string[]) => {
      if (!user || !state || pending || AwardCoordinator.isBusy(user) || !useAuthStore.getState().session) return false;
      const awardIds = ids.filter((id) => !(state.seen ?? []).includes(id)).slice(0, 5);
      if (!awardIds.length) return true;
      return run(
        () =>
          AwardController.commitCreate(user, {
            version: 1,
            id: crypto.randomUUID(),
            createdAt: Date.now(),
            action: 'seen',
            awardIds,
          }),
        true,
      );
    },
    choiceLoading,
    canCheck: !state?.progress || !state.checkedAt || now - state.checkedAt >= AWARD_CHECK_INTERVAL_MS,
    error,
    refresh: () => {
      if (!user || !enabled || !pubkySchema.safeParse(user).success) return Promise.resolve();
      return AwardCoordinator.forUser(user).refresh();
    },
    busy,
    pending,
    isOwn: !!user && user === currentUser,
    choose,
    commit,
    check: () => commit({ version: 1, id: crypto.randomUUID(), createdAt: Date.now(), action: 'check' }),
    retry: () => run(() => AwardController.retry(user!)),
    discard: () => run(() => AwardController.discard(user!)),
  };
}

export function useAwardNotificationCount() {
  const user = useAuthStore((state) => state.currentUserPubky);
  const awards = useAwards(user ?? undefined, true, true);
  return awards.state?.awards.filter((award) => isAwardNew(award, awards.state)).length ?? 0;
}
