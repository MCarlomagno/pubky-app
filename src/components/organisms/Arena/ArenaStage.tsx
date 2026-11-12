'use client';

import { type CSSProperties, type ReactNode, useEffect, useRef } from 'react';
import { useBulkUserAvatars } from '@/hooks/useBulkUserAvatars/useBulkUserAvatars';
import { useMutedUsers } from '@/hooks/useMutedUsers/useMutedUsers';
import type { ArenaTopicFilter } from '@/libs/arena/arena';
import { cn, generateRandomColor, hexToRgba } from '@/libs/utils/utils';
import { AvatarGroup } from '@/molecules/AvatarGroup/AvatarGroup';
import { PostTag } from '@/molecules/PostTag/PostTag';
import type { NexusHotTag } from '@/services/nexus/nexus.types';
import styles from './Arena.module.css';
import { ArenaBackdrop } from './ArenaBackdrop';
import { ArenaTagConnectors } from './ArenaTagConnectors';

const TOPIC_AVATAR_LIMIT = 3;

export function ArenaStage({
  topics,
  topic,
  onTopic,
  isList,
  isGraph,
  children,
  paused = false,
  compact = false,
  allTopicsLabel = 'All topics',
}: {
  topics: NexusHotTag[];
  topic: ArenaTopicFilter;
  onTopic?: (topic: string) => void;
  isList: boolean;
  isGraph: boolean;
  children: ReactNode;
  paused?: boolean;
  compact?: boolean;
  allTopicsLabel?: string;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const { isMuted } = useMutedUsers();
  const selectedTagIndex = topics.findIndex((tag) => tag.label === topic);
  const selectedTag = topics[selectedTagIndex];
  const taggers =
    !isList && !isGraph && selectedTag
      ? [...new Set(selectedTag.taggers_id)].filter((id) => !isMuted(id)).slice(0, TOPIC_AVATAR_LIMIT)
      : [];
  const { getUsersWithAvatars } = useBulkUserAvatars(taggers);
  const tagColor = generateRandomColor(topic ?? 'pubky');
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    let inView = true;
    const update = () => stage.toggleAttribute('data-arena-paused', paused || !inView || document.hidden);
    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting;
        update();
      },
      { rootMargin: '100px' },
    );
    observer.observe(stage);
    document.addEventListener('visibilitychange', update);
    update();
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, [paused]);

  return (
    <div
      ref={stageRef}
      className={cn(styles.stage, (isList || isGraph) && styles.listStage, compact && styles.compactStage)}
      style={{ '--arena-topic-color': tagColor } as CSSProperties}
      inert={paused}
      aria-hidden={paused || undefined}
      data-arena-paused={paused || undefined}
      data-arena-compact={compact || undefined}
    >
      {/* Decorative rings and particles stay behind the interactive content. */}
      <ArenaBackdrop />
      {!isList && !isGraph && (
        <ArenaTagConnectors key={topic ?? 'all-topics'} stageRef={stageRef} topic={topic ?? 'pubky'} />
      )}
      {!isList && !isGraph && (
        <div className={styles.topics} role="group" aria-label={topic === null ? 'Selected ranking' : 'Selected tag'}>
          <div className={styles.topic}>
            <div
              className={cn(styles.topicControl, topic === null && 'pointer-events-none')}
              style={
                {
                  '--arena-tag-scale': 1.25,
                  '--arena-topic-pill-color': tagColor,
                  '--arena-topic-pill-glow': hexToRgba(tagColor, 0.32),
                } as CSSProperties
              }
            >
              {topic === null ? (
                <div className={cn(styles.topicTagGroup, styles.selectedTopicControl)} data-arena-selected-topic>
                  <div className={styles.topicLabel}>
                    <PostTag
                      label={allTopicsLabel}
                      color={tagColor}
                      className={cn('max-w-none shrink-0 rounded-md!', styles.topicTag)}
                      selectedStyle={{ borderColor: tagColor, boxShadow: `inset 0 0 8px 0 ${tagColor}` }}
                      selected
                      tabIndex={-1}
                    />
                  </div>
                </div>
              ) : (
                <div className={cn(styles.topicTagGroup, styles.selectedTopicControl)} data-arena-selected-topic>
                  {selectedTag && (
                    <span className={styles.topicRank} aria-hidden="true">
                      #{selectedTagIndex + 1}
                    </span>
                  )}
                  <div className={styles.topicLabel}>
                    <PostTag
                      label={topic}
                      maxLabelLength={14}
                      className={cn('max-w-none shrink-0', styles.topicTag)}
                      style={selectedTag ? undefined : { borderRadius: 6 }}
                      selectedStyle={{ borderColor: tagColor, boxShadow: `inset 0 0 8px 0 ${tagColor}` }}
                      count={selectedTag?.tagged_count}
                      selected
                      onClick={onTopic ? () => onTopic(topic) : undefined}
                    />
                    {taggers.length > 0 && (
                      <div className={styles.topicTaggers} role="group" aria-label={`${topic} topic taggers`}>
                        <AvatarGroup
                          items={getUsersWithAvatars(taggers)}
                          totalCount={taggers.length}
                          maxAvatars={TOPIC_AVATAR_LIMIT}
                          className={styles.topicAvatars}
                          data-testid={`arena-topic-taggers-${topic}`}
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {children}
    </div>
  );
}
