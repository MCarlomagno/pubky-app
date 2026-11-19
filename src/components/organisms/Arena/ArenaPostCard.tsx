'use client';

import { Trophy } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { Button } from '@/atoms/Button/Button';
import { Card } from '@/atoms/Card/Card';
import { Image } from '@/atoms/Image/Image';
import { Typography } from '@/atoms/Typography/Typography';
import type { UserWithAvatar } from '@/hooks/useBulkUserAvatars/useBulkUserAvatars.types';
import { useRelativeTime } from '@/hooks/useRelativeTime/useRelativeTime';
import {
  type ArenaMetric,
  type ArenaTopicFilter,
  getArenaPopularityScore,
  getArenaPreviewLabel,
  type RankedArenaIdea,
} from '@/libs/arena/arena';
import { arenaPostRankingStats, arenaPostStats } from '@/libs/arena/stats';
import { getHoverTiltProps } from '@/libs/motion/hoverTilt';
import { cn } from '@/libs/utils/utils';
import { PostHeaderTimestamp } from '@/molecules/PostHeaderTimestamp/PostHeaderTimestamp';
import {
  AVATAR_SIZE_BY_HEADER_SIZE,
  GAP_CLASS_BY_HEADER_SIZE,
  USERNAME_CLASS_BY_HEADER_SIZE,
} from '@/molecules/PostHeaderUserInfo/PostHeaderUserInfo.utils';
import { POST_BODY_TYPOGRAPHY_CLASS } from '@/molecules/PostText/PostText.constants';
import { AvatarWithFallback } from '@/organisms/AvatarWithFallback/AvatarWithFallback';
import { AwardTrophy } from '@/organisms/Awards/AwardTrophy';
import styles from './Arena.module.css';
import { ArenaPostPreview } from './ArenaPostPreview';
import { ArenaRank, ArenaStat } from './ArenaStats';
import type { ArenaPostImage } from './useArenaPostImages';

/** The same mini post card in the Arena floor, grid, and graph inspectors. */
export function ArenaPostCard({
  idea,
  metric,
  user,
  image,
  lead = '',
  onOpen,
  onAwards,
  presentation = 'floor',
  previewLines = 2,
  content,
  className,
  style,
  children,
}: {
  idea: RankedArenaIdea;
  metric: ArenaMetric;
  user?: UserWithAvatar;
  image?: ArenaPostImage;
  topic?: ArenaTopicFilter;
  contentLabel?: string;
  lead?: string;
  onOpen: (id: string, trigger?: HTMLElement) => void;
  onAwards?: (user: string, postId?: string) => void;
  presentation?: 'floor' | 'cards' | 'popup' | 'summary';
  /** Clamp the rendered text without shortening the underlying preview. */
  previewLines?: number;
  /** Full post body, rendered outside the header button so links and media remain interactive. */
  content?: ReactNode;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  const { formatRelativeTime } = useRelativeTime();
  const name = user?.name || `${idea.author.slice(0, 6)}…`;
  const leading = metric !== 'newest' && idea.rank === 1 && idea.score > 0;
  const popularityScore = getArenaPopularityScore(idea);
  const showAllStats = metric !== 'newest';
  const indexedAt = Number.isFinite(idea.indexedAt) ? new Date(idea.indexedAt) : null;
  const isFloor = presentation === 'floor' || presentation === 'cards';
  const hasPopHover = presentation === 'summary' || presentation === 'cards';
  const stats = isFloor ? arenaPostStats(idea, metric) : arenaPostRankingStats(idea, metric);
  return (
    <Card
      data-arena-post={idea.id}
      style={style}
      {...getHoverTiltProps({ enabled: hasPopHover })}
      onClick={
        content
          ? (event) => {
              const target = event.target instanceof Element ? event.target : null;
              if (
                event.defaultPrevented ||
                target?.closest(
                  'a,button,input,textarea,select,label,summary,audio,video,[contenteditable="true"],[role="button"],[role="link"]',
                ) ||
                window.getSelection()?.toString()
              )
                return;
              onOpen(idea.id);
            }
          : undefined
      }
      className={cn(
        'min-w-0 gap-0 rounded-md py-0 shadow-2xl shadow-black/60',
        styles.ideaCard,
        presentation === 'cards' && styles.cardsPost,
        leading && !hasPopHover && styles.leader,
        presentation === 'popup' && styles.popupPost,
        presentation === 'summary' && styles.summaryPost,
        hasPopHover &&
          'shadow-none transition-transform duration-200 ease-out hover:z-10 hover:shadow-xl has-[:focus-visible]:z-10 has-[:focus-visible]:shadow-xl motion-safe:hover:scale-110 motion-safe:hover:rotate-(--hover-rotation) motion-safe:has-[:focus-visible]:scale-110 motion-safe:has-[:focus-visible]:rotate-(--hover-rotation)',
        content && 'cursor-pointer',
        className,
      )}
    >
      {children}
      <Button
        overrideDefaults
        type="button"
        className={styles.idea}
        onClick={(event) => onOpen(idea.id, event.currentTarget)}
        aria-haspopup="dialog"
        title="See full post"
        aria-label={`${metric === 'newest' ? 'Position' : 'Rank'} ${idea.rank}, ${name}: ${getArenaPreviewLabel(idea.preview)}. ${idea.tags} tags, ${idea.replies} replies${showAllStats ? `, ${idea.reposts} reposts, ${popularityScore} popularity points` : ''}${leading && lead ? `. ${lead}` : ''}`}
      >
        <span className={cn(styles.ideaHeader, GAP_CLASS_BY_HEADER_SIZE.normal)}>
          <span className={cn('relative size-8 shrink-0', styles.postAvatar)}>
            <AvatarWithFallback
              name={name}
              fallbackSeed={idea.author}
              avatarUrl={user?.avatarUrl}
              size={AVATAR_SIZE_BY_HEADER_SIZE.normal}
              className="size-full"
            />
          </span>
          <div className={cn('min-w-0 flex-1', styles.ideaAuthor)}>
            <Typography
              as="span"
              overrideDefaults
              className={cn('block truncate font-bold text-foreground', USERNAME_CLASS_BY_HEADER_SIZE.normal)}
            >
              {name}
            </Typography>
            <span className={styles.stats}>
              <ArenaRank rank={idea.rank} announce={leading} />
              {metric === 'newest' && indexedAt && (
                <span className={styles.recentTimestamp}>
                  <PostHeaderTimestamp timeAgo={formatRelativeTime(indexedAt)} indexedAt={indexedAt} />
                </span>
              )}
              {stats.map((stat) => (
                <ArenaStat key={stat.kind} {...stat} />
              ))}
            </span>
          </div>
        </span>
        {!content && idea.preview.trim() && (
          <Typography
            as="span"
            overrideDefaults
            style={{ WebkitLineClamp: previewLines }}
            className={cn(
              POST_BODY_TYPOGRAPHY_CLASS,
              'text-secondary-foreground',
              styles.preview,
              leading && lead && styles.previewWithLead,
            )}
          >
            <ArenaPostPreview text={idea.preview} />
          </Typography>
        )}
        {!content && image && (
          <span className={styles.previewMedia} aria-hidden="true">
            <Image
              src={image.src}
              alt=""
              fill={presentation !== 'cards'}
              className={presentation === 'cards' ? 'max-h-160 w-full object-contain' : 'object-cover object-center'}
            />
          </span>
        )}
        {leading && lead && (
          <Typography as="span" overrideDefaults className={styles.leadMargin}>
            <Trophy className="size-3 shrink-0" aria-hidden="true" />
            <span>{lead}</span>
          </Typography>
        )}
      </Button>
      {content && <div className={styles.fullPostContent}>{content}</div>}
      {isFloor && (
        <AwardTrophy
          onActivate={onAwards ? () => onAwards(idea.author, idea.id) : undefined}
          user={idea.author}
          postId={idea.id}
          className={cn(styles.awardIcon, styles.postAward)}
        />
      )}
    </Card>
  );
}
