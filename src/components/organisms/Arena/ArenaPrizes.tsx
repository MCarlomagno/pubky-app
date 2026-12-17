'use client';

import { useState } from 'react';
import Image from 'next/image';
import { ArrowRight, ChevronRight, Clock, Gift, Trophy } from 'lucide-react';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { getUserProfileUrl } from '@/app/routes';
import { Button } from '@/atoms/Button/Button';
import { Heading } from '@/atoms/Heading/Heading';
import { Image as PostImage } from '@/atoms/Image/Image';
import { Link } from '@/atoms/Link/Link';
import { Tag } from '@/atoms/Tag/Tag';
import { usePostDetails } from '@/hooks/usePostDetails/usePostDetails';
import { usePostNavigation } from '@/hooks/usePostNavigation/usePostNavigation';
import { useRequireAuth } from '@/hooks/useRequireAuth/useRequireAuth';
import { buildSearchUrl } from '@/hooks/useTagSearch/useTagSearch.utils';
import { useUserProfile } from '@/hooks/useUserProfile/useUserProfile';
import { ARENA_DASHBOARD_PRESETS } from '@/libs/arena/dashboard';
import {
  monthlyPrize,
  pastWinners,
  previewWeights,
  type PrizeChallenge,
  prizePhase,
  type PrizeWeights,
  sampleWinners,
} from '@/libs/arena/prizes';
import { getArenaUrl } from '@/libs/arena/url';
import { resolveArticleCover } from '@/libs/post/articleCover';
import { canonicalizeTagLabel, formatPublicKey, isPostDeleted } from '@/libs/utils/utils';
import { parseCompositeId } from '@/models/models.utils';
import { User } from '@/molecules/User/User';
import { DialogNewPost } from '@/organisms/DialogNewPost/DialogNewPost';
import { TIMEFRAME } from '@/stores/hot/hot.types';
import { useArenaPostImages } from './useArenaPostImages';

export function ArenaPrizeBanner({ href }: { href: string }) {
  const ui = useTranslations('ArenaPrizes');
  const now = useNow({ updateInterval: 60_000 });
  if (!monthlyPrize) return null;
  const phase = prizePhase(monthlyPrize, now.getTime());
  return (
    <Link
      href={href}
      overrideDefaults
      className="group mt-6 flex items-center gap-4 rounded-md border border-border px-4 py-3 transition-colors hover:bg-secondary sm:px-6"
    >
      <Gift aria-hidden="true" className="size-5 shrink-0 text-brand" />
      <span className="flex min-w-0 flex-1 flex-col gap-1 lg:flex-row lg:items-center lg:gap-6">
        <span className="text-sm text-muted-foreground">
          <span className="font-bold text-brand">{ui('monthly', { month: new Date(monthlyPrize.startsAt) })}</span>
          {phase !== 'preview' && ` · ${ui(phase)}`}
        </span>
        <span className="font-bold">{monthlyPrize.brief?.title ?? ui('title')}</span>
      </span>
      <ArrowRight
        aria-hidden="true"
        className="size-4 shrink-0 text-brand transition-transform group-hover:translate-x-1"
      />
    </Link>
  );
}

function JudgingBar({ weights }: { weights: PrizeWeights }) {
  const ui = useTranslations('ArenaPrizes');
  const format = useFormatter();
  const parts = [
    { label: ui('clarity'), weight: weights.clarity, barClass: 'rounded-l-sm bg-brand' },
    { label: ui('accuracy'), weight: weights.accuracy, barClass: 'bg-pubky-homeserver' },
    { label: ui('originality'), weight: weights.originality, barClass: 'rounded-r-sm bg-pubky-backup' },
  ];
  return (
    <dl className="flex gap-px">
      {parts.map(({ label, weight, barClass }) => (
        <div key={label} style={{ flex: weight }} className="min-w-0">
          <dt className="text-sm wrap-anywhere text-muted-foreground">
            <span aria-hidden="true" className={`mb-2 block h-2.5 ${barClass}`} />
            {label}
          </dt>
          <dd className="text-lg font-bold tabular-nums">{format.number(weight / 100, { style: 'percent' })}</dd>
        </div>
      ))}
    </dl>
  );
}

function Challenge({ challenge }: { challenge: PrizeChallenge }) {
  const { tag, brief, amount, startsAt, endsAt } = challenge;
  const judging = brief?.judging ?? previewWeights;
  const ui = useTranslations('ArenaPrizes');
  const format = useFormatter();
  const { requireAuth } = useRequireAuth();
  const [composing, setComposing] = useState(false);
  const now = useNow({ updateInterval: 60_000 });
  const phase = prizePhase(challenge, now.getTime());
  const canPost = phase !== 'upcoming' && phase !== 'judging';
  const timestamp = phase === 'upcoming' ? startsAt : endsAt;
  const instant = new Date(timestamp);
  const date = format.dateTime(instant, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const time = format.dateTime(instant, {
    hour: '2-digit',
    hourCycle: 'h23',
    minute: '2-digit',
    timeZone: 'UTC',
    timeZoneName: 'short',
  });
  const topicUrl = getArenaUrl({
    ...ARENA_DASHBOARD_PRESETS.popular,
    topic: tag,
    timeframe: TIMEFRAME.THIS_MONTH,
  });

  return (
    <section className="grid gap-5 border-b border-border/70 py-6 sm:gap-8 sm:px-6 sm:py-12 lg:grid-cols-3 lg:gap-10">
      <div className="flex flex-col items-start justify-center gap-4 sm:gap-5 lg:col-span-2 lg:pr-8">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <Heading level={2} size="lg" className="font-medium text-muted-foreground">
            {ui('monthly', { month: new Date(startsAt) })}
          </Heading>
          <Link href={topicUrl} overrideDefaults>
            <Tag name={tag} />
          </Link>
          {phase !== 'preview' && <span className="text-muted-foreground">{ui(phase)}</span>}
        </div>
        <h1 className="text-3xl leading-tight font-bold tracking-tight text-balance sm:text-4xl xl:text-5xl">
          {brief?.title ?? ui('title')}
        </h1>
        {brief && <p className="max-w-prose text-lg text-muted-foreground">{brief.description}</p>}
        <div className="grid w-full grid-cols-1 gap-3 sm:flex sm:flex-wrap sm:items-center">
          {canPost && (
            <Button
              variant="brand"
              onClick={() =>
                requireAuth(() => {
                  if (prizePhase(challenge, Date.now()) !== 'judging') setComposing(true);
                })
              }
            >
              {ui('enter')}
            </Button>
          )}
          <Button variant="outline" asChild>
            <Link overrideDefaults href={topicUrl}>
              {ui('explore')}
              <ChevronRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
        {brief && <p className="text-sm leading-relaxed text-muted-foreground">{ui('considered', { tag })}</p>}
        {brief && (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span>{brief.eligibility}</span>
            <Link href={brief.rulesUrl} className="font-bold">
              {ui('rules')}
            </Link>
          </div>
        )}
      </div>
      <div className="flex flex-col items-start gap-3 sm:gap-4 lg:border-l lg:border-border/70 lg:pl-20 lg:max-xl:-ml-10">
        <div className="flex items-center gap-4 lg:flex-col lg:items-start lg:gap-2">
          <Image
            src="/images/prizes/gift.png"
            alt=""
            width={144}
            height={144}
            className="size-20 sm:size-24 lg:-ml-4 lg:size-36"
          />
          <div className="space-y-1">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{ui('bitcoin', { amount })}</h2>
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Clock aria-hidden="true" className="size-4 shrink-0" />
              <time dateTime={timestamp} className="text-pretty">
                {ui(phase === 'upcoming' ? 'opens' : phase === 'judging' ? 'closed' : 'closes', { date, time })}
              </time>
            </p>
            {brief && <p className="text-sm text-muted-foreground">{ui('sponsor', { name: brief.sponsor })}</p>}
          </div>
        </div>
        <div className="w-full max-w-md space-y-2 sm:space-y-3">
          <h3 className="font-bold">{ui('criteria')}</h3>
          {typeof judging === 'string' ? (
            <p className="text-sm leading-relaxed text-muted-foreground">{judging}</p>
          ) : (
            <JudgingBar weights={judging} />
          )}
        </div>
      </div>
      {composing && <DialogNewPost open initialTag={tag} onOpenChangeAction={setComposing} />}
    </section>
  );
}

function WinnerProfile({ name, postId }: { name: string; postId: string }) {
  const { pubky: author } = parseCompositeId(postId);
  const { profile } = useUserProfile(author);
  return (
    <Link
      href={getUserProfileUrl(author)}
      overrideDefaults
      prefetch={false}
      className="relative z-10 -m-2 block w-fit min-w-0 rounded-md p-2 transition-colors hover:bg-secondary focus-visible:bg-secondary focus-visible:ring-1 focus-visible:ring-brand"
    >
      <User
        showAction={false}
        user={{
          id: author,
          name: profile?.name ?? name,
          handle: formatPublicKey({ key: author }),
          avatar: profile?.avatarUrl,
        }}
      />
    </Link>
  );
}

function WinnerImage({ postId, imageAlt }: { postId: string; imageAlt: string }) {
  const { postDetails } = usePostDetails(postId);
  const visible = postDetails && !postDetails.is_blurred && !isPostDeleted(postDetails) && !postDetails.lock;
  const cover = visible && postDetails.kind === 'long' ? resolveArticleCover(postDetails) : null;
  const coverUri = cover?.cover ?? cover?.coverCandidate;
  const attachments = cover ? (coverUri ? [coverUri] : []) : postDetails?.attachments;
  const images = useArenaPostImages(visible && attachments?.length ? [{ id: postId, attachments }] : []);
  const image = images.get(postId);
  if (!visible || !image) return null;
  return (
    <PostImage src={image.src} alt={imageAlt} className="aspect-video w-24 shrink-0 rounded-md object-cover sm:w-36" />
  );
}

function Winners() {
  const ui = useTranslations('ArenaPrizes');
  const format = useFormatter();
  const { getPostHref } = usePostNavigation();
  const results = monthlyPrize?.brief === null && pastWinners.length === 0 ? sampleWinners : pastWinners;
  return (
    <section className="space-y-4 py-8 sm:px-6 sm:py-10">
      <Heading level={2} size="lg" className="font-medium text-muted-foreground">
        {ui('past')}
      </Heading>
      {results.length === 0 ? (
        <p className="flex items-center gap-3 text-muted-foreground">
          <Trophy aria-hidden="true" className="size-5 shrink-0" />
          {ui('empty')}
        </p>
      ) : (
        <ul className="divide-y divide-border/70">
          {results.map(({ month, tag, amount, winner }) => (
            <li
              key={month}
              className="relative isolate grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-5 lg:grid-cols-[12rem_10rem_minmax(0,1fr)_auto] xl:grid-cols-[15rem_11.5rem_minmax(0,1fr)_auto] xl:gap-6"
            >
              <div className="flex flex-wrap items-center gap-3">
                <time dateTime={month} className="text-sm whitespace-nowrap text-muted-foreground">
                  {format.dateTime(new Date(month + '-01T00:00Z'), {
                    month: 'short',
                    year: 'numeric',
                    timeZone: 'UTC',
                  })}
                </time>
                <Link
                  href={buildSearchUrl([canonicalizeTagLabel(tag)])}
                  overrideDefaults
                  className="relative z-10 min-w-0"
                >
                  <Tag name={tag} />
                </Link>
              </div>
              <div className="col-span-2 min-w-0 lg:col-span-1">
                <WinnerProfile {...winner} />
              </div>
              <Link
                href={getPostHref(winner.postId)}
                aria-label={winner.title}
                overrideDefaults
                className="group col-span-2 flex min-w-0 items-center gap-4 after:absolute after:inset-0 after:rounded-md focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-brand sm:gap-5 lg:col-span-1"
              >
                <div className="min-w-0 flex-1 space-y-1 wrap-anywhere">
                  <p className="font-bold transition-colors group-hover:text-brand">{winner.title}</p>
                  <p className="text-sm text-muted-foreground">{winner.reason}</p>
                </div>
                {winner.imageAlt && <WinnerImage postId={winner.postId} imageAlt={winner.imageAlt} />}
              </Link>
              <strong className="col-start-2 row-start-1 text-right font-bold whitespace-nowrap tabular-nums lg:col-auto lg:row-auto">
                {ui('bitcoin', { amount })}
              </strong>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function ArenaPrizes() {
  return (
    <>
      {monthlyPrize && <Challenge challenge={monthlyPrize} />}
      <Winners />
    </>
  );
}
