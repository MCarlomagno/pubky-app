import { useFormatter, useTranslations } from 'next-intl';
import { Container } from '@/atoms/Container/Container';
import { Typography } from '@/atoms/Typography/Typography';
import type { UserStatsProps } from './UserStats.types';

/**
 * UserStats
 *
 * Labelled TAGS / POSTS counts shared by user list items and suggestion cards.
 */
export function UserStats({ tags, posts, followers }: UserStatsProps) {
  const ui = useTranslations('UserStats');
  const format = useFormatter();
  return (
    <Container data-slot="user-stats" overrideDefaults className="flex shrink-0 items-center gap-3">
      {followers !== undefined ? (
        <Container className="items-start">
          <Typography
            data-slot="user-stat-label"
            className="text-xs font-medium tracking-[1.2px] text-muted-foreground uppercase"
          >
            {ui('followers')}
          </Typography>
          <Typography size="sm" className="font-bold">
            {format.number(followers)}
          </Typography>
        </Container>
      ) : (
        <>
          <Container className="items-start">
            <Typography
              data-slot="user-stat-label"
              className="text-xs font-medium tracking-[1.2px] text-muted-foreground uppercase"
            >
              {ui('tags')}
            </Typography>
            <Typography data-cy="profile-follower-item-tags-count" size="sm" className="font-bold">
              {tags}
            </Typography>
          </Container>
          <Container className="items-start">
            <Typography
              data-slot="user-stat-label"
              className="text-xs font-medium tracking-[1.2px] text-muted-foreground uppercase"
            >
              {ui('posts')}
            </Typography>
            <Typography data-cy="profile-follower-item-posts-count" size="sm" className="font-bold">
              {posts}
            </Typography>
          </Container>
        </>
      )}
    </Container>
  );
}
