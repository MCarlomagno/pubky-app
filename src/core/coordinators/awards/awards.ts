import { AwardController } from '@/controllers/award/award';
import { AWARD_CHECK_INTERVAL_MS, type AwardSnapshot } from '@/libs/awards/awards';
import { toast } from '@/molecules/Toaster/toast';
import { useAuthStore } from '@/stores/auth/auth.store';

export interface AwardView {
  state?: AwardSnapshot;
  error: string;
  now: number;
  busy: boolean;
  pending: boolean;
}

const POLL_INTERVAL = 60_000;
type Listener = (view: AwardView) => void;

/** One polling lifecycle per observed account; idle entries briefly retain cooldowns. */
export class AwardCoordinator {
  private static entries = new Map<string, AwardCoordinator>();
  private listeners = new Map<Listener, boolean>();
  private interval?: ReturnType<typeof setInterval>;
  private eviction?: ReturnType<typeof setTimeout>;
  private refreshing?: Promise<void>;
  private syncing?: Promise<AwardSnapshot>;
  private generation = 0;
  private syncAttempt = 0;
  private checkAttempt = 0;
  private failures = 0;
  private view: AwardView = { error: '', now: Date.now(), busy: false, pending: false };

  private constructor(private user: string) {}

  static forUser(user: string) {
    let entry = this.entries.get(user);
    if (!entry) {
      entry = new AwardCoordinator(user);
      this.entries.set(user, entry);
    }
    return entry;
  }

  static isBusy(user: string) {
    return Boolean(this.entries.get(user)?.syncing);
  }

  private update(changes: Partial<AwardView>) {
    this.view = { ...this.view, ...changes };
    for (const listener of this.listeners.keys()) listener(this.view);
  }

  subscribe(listener: Listener, autoCheck: boolean) {
    clearTimeout(this.eviction);
    this.eviction = undefined;
    this.listeners.set(listener, autoCheck);
    listener(this.view);
    if (!this.interval) {
      const generation = this.generation;
      void AwardController.get(this.user)
        .then((state) => {
          if (state && !this.view.state && generation === this.generation) this.update({ state });
        })
        .catch(() => {});
      this.interval = setInterval(this.onWake, POLL_INTERVAL);
      window.addEventListener('online', this.onWake);
      void this.refresh();
    } else if (!this.refreshing) {
      // A newly mounted auto-check consumer can enable reconciliation without
      // starting another GET or another polling schedule.
      void this.reconcile().catch(() => {});
    }
    return () => {
      this.listeners.delete(listener);
      if (!this.listeners.size) {
        clearInterval(this.interval);
        this.interval = undefined;
        window.removeEventListener('online', this.onWake);
        this.release();
      }
    };
  }

  private release() {
    if (this.listeners.size || this.refreshing || this.syncing || this.eviction) return;
    // Keep cooldowns and failure counts across navigation, without retaining
    // every visited account for the lifetime of the tab.
    this.eviction = setTimeout(() => {
      this.eviction = undefined;
      if (!this.listeners.size && !this.refreshing && !this.syncing && AwardCoordinator.entries.get(this.user) === this)
        AwardCoordinator.entries.delete(this.user);
    }, AWARD_CHECK_INTERVAL_MS);
  }

  private onWake = () => {
    if (!document.hidden) void this.refresh();
  };

  private invalidate() {
    this.generation++;
    if (this.refreshing) {
      // Do not reuse a recipient GET that predates the recognition.
      void this.refreshing.then(() => {
        if (this.listeners.size) void this.refresh();
      });
    } else if (this.listeners.size) void this.refresh();
  }

  private canSync() {
    const auth = useAuthStore.getState();
    return (
      this.listeners.size > 0 &&
      auth.currentUserPubky === this.user &&
      Boolean(auth.session) &&
      auth.restoreStatus === 'ready' &&
      !auth.isLoggingOut &&
      !document.hidden
    );
  }

  private async reconcile() {
    if (!this.canSync() || this.syncing || !this.view.state) return;
    const queued = await AwardController.pending(this.user);
    if (!this.canSync() || this.syncing) return;
    const checkedAt = Math.max(this.view.state.progress ? (this.view.state.checkedAt ?? 0) : 0, this.checkAttempt);
    if (queued && Date.now() - this.syncAttempt >= POLL_INTERVAL) {
      await this.run(() => AwardController.retry(this.user));
    } else if (
      !queued &&
      [...this.listeners.values()].some(Boolean) &&
      Date.now() - checkedAt >= AWARD_CHECK_INTERVAL_MS
    ) {
      this.checkAttempt = Date.now();
      await this.run(() =>
        AwardController.commitCreate(this.user, {
          version: 1,
          id: crypto.randomUUID(),
          createdAt: Date.now(),
          action: 'check',
        }),
      );
    }
  }

  refresh() {
    if (this.refreshing) return this.refreshing;
    const generation = this.generation;
    const request = (async () => {
      this.update({ now: Date.now() });
      try {
        const state = await AwardController.fetch(this.user);
        // A GET already in flight when an action started cannot replace its result.
        if (generation !== this.generation) return;
        this.update({ state, error: '' });
        await this.reconcile();
      } catch (error) {
        if (generation === this.generation)
          this.update({ error: error instanceof Error ? error.message : 'Could not load awards.' });
      } finally {
        await this.updatePending();
      }
    })().finally(() => {
      this.refreshing = undefined;
      this.release();
    });
    this.refreshing = request;
    return request;
  }

  private async updatePending() {
    const pending = await AwardController.pending(this.user).catch(() => undefined);
    this.update({
      busy: Boolean(this.syncing),
      pending: this.user === useAuthStore.getState().currentUserPubky && Boolean(pending) && !this.syncing,
    });
  }

  run(action: () => Promise<AwardSnapshot>) {
    if (this.syncing) return this.syncing;
    clearTimeout(this.eviction);
    this.eviction = undefined;
    const previousIssued = new Set(this.view.state?.issued.map((award) => award.id));
    this.generation++;
    this.syncAttempt = Date.now();
    const request = Promise.resolve()
      .then(action)
      .then((state) => {
        this.generation++;
        this.failures = 0;
        this.update({ state, error: '' });
        // Recognition affects the recipient too, but unrelated authors stay quiet.
        for (const recipient of new Set(
          state.issued.filter((award) => !previousIssued.has(award.id)).map((award) => award.recipient),
        )) {
          if (recipient !== this.user) AwardCoordinator.entries.get(recipient)?.invalidate();
        }
        return state;
      })
      .catch((error) => {
        this.generation++;
        this.failures++;
        this.update({ error: error instanceof Error ? error.message : 'Could not save this award.' });
        if (this.failures === 3 && useAuthStore.getState().currentUserPubky === this.user)
          toast({
            variant: 'warning',
            description: 'Your award updates are taking longer to sync. We’ll keep trying automatically.',
          });
        throw error;
      })
      .finally(async () => {
        this.syncing = undefined;
        await this.updatePending();
        this.release();
      });
    this.syncing = request;
    this.update({ busy: true, pending: false });
    return request;
  }
}
