'use client';
import { useState } from 'react';
import { ArrowLeft, CircleUserRound, ExternalLink, Eye, EyeOff, Loader2 } from 'lucide-react';
import { POST_ROUTES, PROFILE_ROUTES } from '@/app/routes';
import { Button } from '@/atoms/Button/Button';
import { Card } from '@/atoms/Card/Card';
import { Container } from '@/atoms/Container/Container';
import { Label } from '@/atoms/Label/Label';
import { Link } from '@/atoms/Link/Link';
import { useAwards } from '@/hooks/useAwards/useAwards';
import { useUserProfile } from '@/hooks/useUserProfile/useUserProfile';
import { type AwardReceipt, badgeById, type BadgeId } from '@/libs/awards/awards';
import { isAwardVisible } from '@/libs/awards/visibility';
import type { Pubky } from '@/models/models.types';
import { ArenaBackdrop } from '../Arena/ArenaBackdrop';
import { AWARD_ART_SIZES, AwardArt } from './AwardArt';
import { AwardProgress } from './AwardProgress';
import styles from './Awards.module.css';
import { AwardStatusRows, type AwardStatusState } from './AwardStatusRows';

export function AwardIssuer({ award }: { award: AwardReceipt }) {
  // The automatic issuer is this Arena service, not an endorsed Pubky identity.
  return award.source === 'arena' ? <span>Pubky Arena</span> : <UserIssuer user={award.issuer} />;
}
function UserIssuer({ user }: { user: string }) {
  const { profile } = useUserProfile(user as Pubky);
  return (
    <Link href={`${PROFILE_ROUTES.PROFILE}/${user}`} className="text-[length:inherit] no-underline">
      {profile?.name || `${user.slice(0, 8)}…`}
    </Link>
  );
}
export function AwardActions({
  award,
  awards,
  details,
}: {
  award: AwardReceipt;
  awards: ReturnType<typeof useAwards>;
  details?: () => void;
}) {
  const [confirmHide, setConfirmHide] = useState(false);
  if (!awards.isOwn) return null;
  const status = awards.state?.choices[award.id];
  const worn = awards.state?.worn.includes(award.id);
  const loadingAction = awards.choiceLoading?.id === award.id ? awards.choiceLoading.action : undefined;
  const wearingLoading = loadingAction === 'wear' || loadingAction === 'remove';
  const hidingLoading = loadingAction === 'hide' || loadingAction === 'show';
  const disabled = awards.busy || awards.pending || !!loadingAction;
  if (confirmHide)
    return (
      <section aria-label="Hide award confirmation" className="w-full space-y-4 rounded-md bg-card p-6">
        <h3 className="font-semibold">Hide ‘{badgeById(award.badge).name}’?</h3>
        <p className="text-sm text-muted-foreground">
          This removes it from your public awards and profile across the platform. You can later choose to make it
          visible again.
        </p>
        <div className="flex justify-end gap-2">
          <Button autoFocus variant="secondary" size="sm" onClick={() => setConfirmHide(false)}>
            Cancel
          </Button>
          <Button
            size="sm"
            disabled={disabled}
            onClick={() => {
              setConfirmHide(false);
              void awards.choose(award, 'hide');
            }}
          >
            Hide
          </Button>
        </div>
      </section>
    );
  return (
    <div className={details ? 'flex flex-wrap items-center gap-2' : 'flex flex-wrap items-center justify-center gap-3'}>
      {details && (
        <Button size="sm" variant="secondary" onClick={details}>
          <Eye className="size-4" aria-hidden="true" /> Details
        </Button>
      )}
      {awards.isOwn && (
        <div className={details ? 'contents' : 'flex flex-wrap justify-center gap-2'}>
          {isAwardVisible(status) && (
            <Button
              size="sm"
              variant="secondary"
              disabled={disabled}
              aria-busy={wearingLoading}
              className="disabled:text-muted-foreground"
              onClick={() => void awards.choose(award, worn ? 'remove' : 'wear')}
            >
              <CircleUserRound className="size-4" aria-hidden="true" />
              {worn ? 'Unwear' : 'Wear'}
              {wearingLoading && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            </Button>
          )}
          <Button
            size="sm"
            variant={isAwardVisible(status) ? 'outline' : 'secondary'}
            disabled={disabled}
            aria-busy={hidingLoading}
            className="disabled:text-muted-foreground"
            onClick={() => {
              if (isAwardVisible(status)) setConfirmHide(true);
              else void awards.choose(award, 'show');
            }}
          >
            {isAwardVisible(status) ? (
              <EyeOff className="size-4" aria-hidden="true" />
            ) : (
              <Eye className="size-4" aria-hidden="true" />
            )}
            {isAwardVisible(status) ? 'Hide' : 'Show in awards'}
            {hidingLoading && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          </Button>
        </div>
      )}
    </div>
  );
}
export function AwardDetails({
  badge,
  award,
  awards,
  back,
  backLabel,
  statusSummary,
  showRecipient = false,
}: {
  badge: BadgeId;
  award?: AwardReceipt;
  awards: ReturnType<typeof useAwards>;
  back: () => void;
  backLabel: string;
  statusSummary: AwardStatusState;
  showRecipient?: boolean;
}) {
  const definition = badgeById(badge);
  const unearned = !award && !awards.state?.awards.some((received) => received.badge === badge);
  return (
    <div className="relative isolate flex flex-col gap-4">
      <div className={styles.detailBackdrop}>
        <ArenaBackdrop />
      </div>
      <Button variant="ghost" size="sm" className="self-start" onClick={back}>
        <ArrowLeft className="size-4" aria-hidden="true" /> {backLabel}
      </Button>
      <div className="mx-auto w-full max-w-lg space-y-4 text-center">
        <Card className="items-center gap-0 rounded-md bg-transparent px-6 text-center shadow-none">
          <div className={styles.detailArtShadow}>
            <AwardArt
              badge={badge}
              size={AWARD_ART_SIZES.detail}
              className={`${styles.detailArt} size-66 sm:size-78`}
              unearned={unearned}
              hidden={statusSummary.status === 'hidden'}
            />
          </div>
          <h3 className="relative z-10 mt-2 text-2xl font-semibold">{definition.name}</h3>
          <p className="relative z-10 mt-1 text-sm text-muted-foreground">
            {unearned ? definition.unearnedDescription : definition.description}
          </p>
          <div className="mt-4 w-full">
            <AwardStatusRows badge={badge} {...statusSummary} layout="inline" />
          </div>
        </Card>
        <Container display="grid" className="gap-4 px-6 sm:px-0">
          {!award && (
            <div className="min-w-0 text-sm wrap-break-word">
              <p className="mb-1 text-xs font-semibold text-muted-foreground">HOW TO EARN</p>
              {definition.criteria}
            </div>
          )}
          {unearned && awards.isOwn && definition.source === 'arena' && <AwardProgress badge={badge} awards={awards} />}
          {award && (
            <div className="flex min-w-0 flex-col gap-4">
              <dl className="flex flex-wrap justify-center gap-x-8 gap-y-8 text-sm [&_dt]:justify-center [&>div]:max-w-full [&>div]:min-w-0 [&>div]:space-y-1 [&>div]:wrap-break-word">
                <div>
                  <Label asChild className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    <dt>Date</dt>
                  </Label>
                  <dd>{new Date(award.issuedAt).toLocaleDateString()}</dd>
                </div>
                <div>
                  <Label asChild className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    <dt>Awarded by</dt>
                  </Label>
                  <dd>
                    <AwardIssuer award={award} />
                  </dd>
                </div>
                {award.postId && (
                  <div>
                    <Label asChild className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                      <dt>Contribution</dt>
                    </Label>
                    <dd>
                      <Link
                        className="text-[length:inherit] no-underline"
                        href={`${POST_ROUTES.POST}/${award.postId.replace(':', '/')}`}
                      >
                        See contribution
                      </Link>
                    </dd>
                  </div>
                )}
                {showRecipient && (
                  <div>
                    <Label asChild className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                      <dt>Awarded to</dt>
                    </Label>
                    <dd>
                      <UserIssuer user={award.recipient} />
                    </dd>
                  </div>
                )}
                <div className="basis-full">
                  <Label asChild className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    <dt>Why</dt>
                  </Label>
                  <dd>{award.source === 'arena' ? definition.achievement : award.reason}</dd>
                </div>
              </dl>
              <div className="flex flex-wrap justify-center gap-4 text-sm empty:hidden">
                {award.artifact && (
                  <Link
                    className="inline-flex items-center gap-1 text-[length:inherit] no-underline"
                    href={award.artifact}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    What they made <ExternalLink className="size-3" />
                  </Link>
                )}
              </div>
            </div>
          )}
        </Container>
        {award && awards.isOwn && (
          <div className="pt-4">
            <AwardActions award={award} awards={awards} />
          </div>
        )}
      </div>
    </div>
  );
}
