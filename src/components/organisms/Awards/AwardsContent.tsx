'use client';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { Check, Gift, Trophy } from 'lucide-react';
import { Button } from '@/atoms/Button/Button';
import { Heading } from '@/atoms/Heading/Heading';
import { Label } from '@/atoms/Label/Label';
import { useAwards } from '@/hooks/useAwards/useAwards';
import { useRequireAuth } from '@/hooks/useRequireAuth/useRequireAuth';
import { type AwardReceipt, type BadgeId, badges } from '@/libs/awards/awards';
import { awardCardStatus, isAwardVisible } from '@/libs/awards/visibility';
import { ArenaFilterMenu } from '@/organisms/Arena/ArenaFilterMenu';
import { useAuthStore } from '@/stores/auth/auth.store';
import { AwardCard } from './AwardCard';
import { AwardDetails } from './AwardDetails';
import { AwardGivenDetails } from './AwardGivenDetails';
import { AwardRecipient } from './AwardRecipient';
import styles from './Awards.module.css';
import { AwardSeen } from './AwardSeen';

export type AwardsView = 'all' | 'collection' | 'awarded';
export interface AwardsNavigation {
  tab: AwardsView;
  selected?: { badge: BadgeId; award?: AwardReceipt };
  onTabChange: (tab: AwardsView) => void;
  onSelect: (selection: { badge: BadgeId; award?: AwardReceipt }) => void;
  onBack: () => void;
}

export function AwardsContent({
  open,
  user,
  initialAward,
  showcase = false,
  postId,
  embedded = false,
  onCreatePost,
  navigation,
  controlsTarget,
}: {
  controlsTarget?: HTMLElement | null;
  navigation?: AwardsNavigation;
  embedded?: boolean;
  open: boolean;
  user?: string;
  initialAward?: AwardReceipt;
  showcase?: boolean;
  postId?: string;
  onCreatePost?: () => void;
}) {
  const currentUser = useAuthStore((state) => state.currentUserPubky);
  const owner = user ?? currentUser ?? undefined;
  const awards = useAwards(owner, open, !showcase);
  const { requireAuth } = useRequireAuth();
  const [localTab, setLocalTab] = useState<AwardsView>(showcase || embedded ? 'collection' : 'all');
  const [localSelected, setLocalSelected] = useState<{ badge: BadgeId; award?: AwardReceipt } | undefined>(
    initialAward ? { badge: initialAward.badge, award: initialAward } : undefined,
  );
  const tab = navigation?.tab ?? localTab;
  const selected = navigation ? navigation.selected : localSelected;
  const setTab = navigation?.onTabChange ?? setLocalTab;
  const select = navigation?.onSelect ?? setLocalSelected;
  const back = navigation?.onBack ?? (() => setLocalSelected(undefined));
  const earnedBadgeIds = new Set(awards.state?.awards.map((award) => award.badge));
  const visibleAwards =
    awards.state?.awards.filter((a) =>
      postId
        ? a.source === 'user' && a.postId === postId && isAwardVisible(awards.state?.choices[a.id])
        : showcase
          ? isAwardVisible(awards.state?.choices[a.id])
          : isAwardVisible(awards.state?.choices[a.id]),
    ) ?? [];
  const hiddenAwards =
    awards.isOwn && !showcase
      ? (awards.state?.awards.filter((a) => !isAwardVisible(awards.state?.choices[a.id])) ?? [])
      : [];
  const isEmptyGivenState = tab === 'awarded' && awards.state?.issued.length === 0;
  const filter = (
    <ArenaFilterMenu<AwardsView>
      label="Awards view"
      value={tab}
      onChange={setTab}
      iconOnly="mobile"
      menuClassName="w-48"
      options={[
        { value: 'all', icon: Trophy, label: 'All Awards' },
        { value: 'collection', icon: Check, label: awards.isOwn ? 'My awards' : 'Awards' },
        { value: 'awarded', icon: Gift, label: 'Given' },
      ]}
    />
  );
  return (
    <div className="flex flex-col gap-4">
      {!embedded && !navigation && (
        <div className="pr-6">
          <h2 className="text-lg font-semibold">{selected ? 'Award' : postId ? 'Awards for this post' : 'Awards'}</h2>
        </div>
      )}
      {selected ? (
        tab === 'awarded' && selected.award ? (
          <AwardGivenDetails award={selected.award} back={back} />
        ) : (
          <AwardSeen
            id={selected.award?.id ?? ''}
            awards={selected.award && !showcase ? awards : { ...awards, isOwn: false }}
          >
            <AwardDetails {...selected} awards={showcase ? { ...awards, isOwn: false } : awards} back={back} />
          </AwardSeen>
        )
      ) : (
        <>
          {!showcase &&
            !embedded &&
            (controlsTarget ? createPortal(filter, controlsTarget) : <div className="flex justify-end">{filter}</div>)}
          <div className={`${styles.sections} ${embedded || controlsTarget ? 'space-y-6' : 'space-y-6 pt-4'}`}>
            {tab === 'awarded' && (
              <>
                {!owner && (
                  <div className="py-8 text-center">
                    <Gift className="mx-auto mb-3 size-7 text-muted-foreground" />
                    <p className="text-sm">Recognize a contribution that mattered to you.</p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Give someone an award and tell them why their contribution made a difference.
                    </p>
                    <Button variant="secondary" size="sm" className="mt-4" onClick={() => requireAuth(() => {})}>
                      Give awards
                    </Button>
                  </div>
                )}
                {owner && !awards.state && !awards.error && (
                  <p role="status" className="text-sm text-muted-foreground">
                    Loading awarded recognitions…
                  </p>
                )}
                {owner && awards.state && !awards.state.issued.length && (
                  <div className="py-8 text-center">
                    <Gift className="mx-auto mb-3 size-7 text-muted-foreground" />
                    <p className="text-base">No recognitions awarded yet.</p>
                    <p className="mt-2 text-sm text-muted-foreground">
                      Give someone an award and tell them why their contribution made a difference.
                      <span className="mt-1 block">
                        Hand out recognition awards by using the award button on posts. You can give 3 awards each week{' '}
                        <span className="text-foreground">({awards.state.remaining} remaining)</span>.
                      </span>
                    </p>
                    <Button asChild variant="secondary" size="sm" className="mt-4">
                      <Link href="/home">Award posts in feed</Link>
                    </Button>
                  </div>
                )}
              </>
            )}
            {tab === 'collection' && !awards.state && owner && !awards.error && (
              <p role="status" className="py-8 text-center text-sm text-muted-foreground">
                Loading your awards…
              </p>
            )}
            {tab !== 'all' && !awards.state && owner && awards.error && (
              <div className="space-y-3 py-8 text-center">
                <p role="alert" className="text-sm text-muted-foreground">
                  Could not load awards. Please try again.
                </p>
                <Button variant="outline" size="sm" onClick={() => void awards.refresh()}>
                  Retry
                </Button>
              </div>
            )}
            {tab === 'collection' && (!owner || awards.state) && !visibleAwards.length && (
              <div className="py-8 text-center">
                <Trophy className="mx-auto mb-3 size-7 text-muted-foreground" />
                <p className="text-base">Your story starts with a contribution.</p>
                <p className="mt-2 text-sm text-muted-foreground">
                  Contribute to earn an activity badge or receive recognition from someone.
                </p>
                {!showcase && awards.isOwn && currentUser && onCreatePost && (
                  <Button variant="secondary" size="sm" className="mt-4" onClick={onCreatePost}>
                    Create a post
                  </Button>
                )}
                {!currentUser && !showcase && (
                  <Button variant="secondary" size="sm" className="mt-4" onClick={() => requireAuth(() => {})}>
                    Earn awards
                  </Button>
                )}
              </div>
            )}
            {(['arena', 'user'] as const).map((source) => {
              const items =
                tab === 'all'
                  ? badges
                      .filter((badge) => badge.source === source)
                      .sort((a, b) => Number(earnedBadgeIds.has(b.id)) - Number(earnedBadgeIds.has(a.id)))
                      .map((badge) => ({
                        badge,
                        award:
                          visibleAwards.find(
                            (award) => award.badge === badge.id && awards.state?.worn.includes(award.id),
                          ) ?? visibleAwards.find((award) => award.badge === badge.id),
                      }))
                  : (tab === 'awarded' ? (awards.state?.issued ?? []) : visibleAwards)
                      .filter((award) => award.source === source)
                      .map((award) => ({
                        badge: badges.find((badge) => badge.id === award.badge)!,
                        award,
                      }));
              const showEmptyRecognition =
                source === 'user' && tab === 'collection' && !showcase && !!awards.state && visibleAwards.length > 0;
              if (!items.length && !showEmptyRecognition) return null;
              return (
                <section key={source}>
                  <div className="sm:p-6">
                    <Heading level={2} size="lg" className="font-medium text-muted-foreground">
                      {source === 'arena' ? 'Achievements' : 'Recognition'}
                    </Heading>
                    <p className="mt-1 text-sm text-secondary-foreground">
                      {source === 'arena' ? 'Based on platform activity' : 'Praise from others'}
                    </p>
                  </div>
                  {!items.length && (
                    <p className="text-sm text-muted-foreground sm:p-6">Did not receive any recognition awards yet.</p>
                  )}
                  <div className={`${styles.gallery} ${source === 'user' && tab === 'all' ? styles.galleryUser : ''}`}>
                    {items.map(({ badge, award }) => (
                      <AwardSeen
                        key={award?.id ?? badge.id}
                        id={award && tab === 'collection' ? award.id : ''}
                        awards={award && tab === 'collection' ? awards : { ...awards, isOwn: false }}
                      >
                        <AwardCard
                          badge={badge.id}
                          unearned={tab === 'all' && !earnedBadgeIds.has(badge.id)}
                          status={award && tab !== 'awarded' ? awardCardStatus(award, awards.state) : undefined}
                          given={
                            tab === 'awarded' ||
                            (!showcase && awards.isOwn && awards.state?.issued.some((item) => item.badge === badge.id))
                          }
                          showStatus={tab === 'collection'}
                          onClick={() => select({ badge: badge.id, award })}
                        >
                          {tab === 'awarded' && award && <AwardRecipient user={award.recipient} />}
                        </AwardCard>
                      </AwardSeen>
                    ))}
                  </div>
                </section>
              );
            })}
            {tab === 'collection' && hiddenAwards.length > 0 && (
              <section aria-label="Hidden awards">
                <Label asChild className="text-xs font-medium tracking-wide text-muted-foreground uppercase sm:p-6">
                  <p>HIDDEN</p>
                </Label>
                <div className={styles.gallery}>
                  {hiddenAwards.map((award) => (
                    <AwardSeen key={award.id} id={award.id} awards={awards}>
                      <AwardCard
                        badge={award.badge}
                        status="hidden"
                        given={awards.state?.issued.some((item) => item.badge === award.badge)}
                        onClick={() => select({ badge: award.badge, award })}
                      />
                    </AwardSeen>
                  ))}
                </div>
              </section>
            )}
          </div>
          {!showcase &&
            tab !== 'all' &&
            !isEmptyGivenState &&
            (tab === 'awarded' ? !!currentUser : !awards.isOwn && !currentUser) && (
              <div className="text-base leading-6 text-muted-foreground sm:p-6">
                {awards.isOwn ? (
                  <p>
                    {tab !== 'collection' && (
                      <>
                        Hand out recognition awards by using the award button on posts. You can give 3 awards each week
                        {awards.state && (
                          <>
                            {' '}
                            <span className="text-foreground">({awards.state.remaining} remaining)</span>
                          </>
                        )}
                        .
                      </>
                    )}
                  </p>
                ) : (
                  !currentUser &&
                  owner &&
                  (tab !== 'collection' || visibleAwards.length > 0) && (
                    <Button variant="secondary" size="sm" onClick={() => requireAuth(() => {})}>
                      Earn awards
                    </Button>
                  )
                )}
                {!awards.isOwn && tab === 'awarded' && (
                  <p className={!currentUser ? 'mt-2' : undefined}>
                    Hand out recognition awards by using the award button on posts. You can give 3 awards each week.
                  </p>
                )}
              </div>
            )}
        </>
      )}
    </div>
  );
}
