'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { APP_ROUTES } from '@/app/routes';
import { Button } from '@/atoms/Button/Button';
import { useAwards } from '@/hooks/useAwards/useAwards';
import { getAwardsUrl } from '@/libs/arena/url';
import { badges, postIdSchema, pubkySchema } from '@/libs/awards/awards';
import { isAwardVisible } from '@/libs/awards/visibility';
import { DialogNewPost } from '@/organisms/DialogNewPost/DialogNewPost';
import { useAuthStore } from '@/stores/auth/auth.store';
import { AwardsContent, type AwardsNavigation, type AwardsView } from './AwardsContent';
import { RecognizeDialog } from './RecognizeDialog';

/** Award selections live in the URL, so browser Back restores the gallery or previous tab. */
export function AwardsPage({ controlsTarget }: { controlsTarget?: HTMLElement | null }) {
  const params = useSearchParams();
  const router = useRouter();
  const currentUser = useAuthStore((state) => state.currentUserPubky);
  const requestedUser = params.get('awardUser');
  const user = requestedUser ?? currentUser ?? undefined;
  const postId = params.get('awardPost') ?? undefined;
  const recognize = params.get('recognize');
  const validUser = !requestedUser || pubkySchema.safeParse(requestedUser).success;
  const validPost = !postId || postIdSchema.safeParse(postId).success;
  const awards = useAwards(validUser ? user : undefined, validPost);
  const [newPostOpen, setNewPostOpen] = useState(false);
  const view = params.get('awardsView');
  const showcase =
    params.get('showcase') === 'true' || Boolean(postId || (requestedUser && requestedUser !== currentUser));
  const tab: AwardsView = view === 'collection' || view === 'awarded' ? view : showcase ? 'collection' : 'all';
  const awardId = params.get('award');
  const award = (tab === 'awarded' ? awards.state?.issued : awards.state?.awards)?.find((item) => item.id === awardId);
  const badge = badges.find((item) => item.id === params.get('badge'));
  function navigate(changes: Record<string, string | undefined>) {
    const next = new URLSearchParams(params.toString());
    next.set('tab', 'awards');
    for (const [key, value] of Object.entries(changes)) {
      if (value === undefined) next.delete(key);
      else next.set(key, value);
    }
    router.push(`${APP_ROUTES.ARENA}?${next}`);
  }
  const back = () => navigate({ award: undefined, badge: undefined, recognize: undefined });
  const backButton = (
    <Button size="sm" variant="ghost" onClick={back}>
      <ArrowLeft className="size-4" aria-hidden="true" />{' '}
      {tab === 'collection' ? 'Earned awards' : tab === 'awarded' ? 'Given awards' : 'All awards'}
    </Button>
  );
  if (!validUser || !validPost || (recognize && !postIdSchema.safeParse(recognize).success)) {
    return (
      <div className="space-y-4">
        <p role="alert">This award link isn’t valid.</p>
        <Button variant="secondary" size="sm" onClick={() => router.push(getAwardsUrl())}>
          All awards
        </Button>
      </div>
    );
  }
  if (awardId && user && !awards.state)
    return (
      <div className="space-y-4">
        {backButton}
        <p role={awards.error ? 'alert' : 'status'}>{awards.error || 'Loading award…'}</p>
      </div>
    );
  if (
    awardId &&
    (!award ||
      (postId && award.postId !== postId) ||
      ((showcase || !awards.isOwn) && !isAwardVisible(awards.state?.choices[award.id])))
  ) {
    return (
      <div className="space-y-4">
        {backButton}
        <p role="status">Award unavailable.</p>
      </div>
    );
  }
  const navigation: AwardsNavigation = {
    tab,
    selected: award ? { badge: award.badge, award } : badge ? { badge: badge.id } : undefined,
    onTabChange: (tab) => navigate({ awardsView: tab, award: undefined, badge: undefined }),
    onSelect: ({ badge, award }) => navigate({ award: award?.id, badge: award ? undefined : badge }),
    onBack: back,
  };
  return (
    <section aria-label="Awards" className="w-full">
      <AwardsContent
        open
        user={user}
        postId={postId}
        showcase={showcase}
        navigation={navigation}
        controlsTarget={controlsTarget}
        onCreatePost={() => setNewPostOpen(true)}
      />
      <DialogNewPost open={newPostOpen} onOpenChangeAction={setNewPostOpen} />
      {recognize && (
        <RecognizeDialog
          key={recognize}
          postId={recognize}
          open
          onOpenChange={(open) => {
            if (!open) navigate({ recognize: undefined });
          }}
        />
      )}
    </section>
  );
}
