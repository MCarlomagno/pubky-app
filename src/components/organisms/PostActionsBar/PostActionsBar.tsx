'use client';

import { useState } from 'react';
import { Ellipsis, MessageCircle, Repeat, Tag, Trophy } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/atoms/Button/Button';
import { Container } from '@/atoms/Container/Container';
import { Typography } from '@/atoms/Typography/Typography';
import { usePostCounts } from '@/hooks/usePostCounts/usePostCounts';
import { usePostDetails } from '@/hooks/usePostDetails/usePostDetails';
import { useRequireAuth } from '@/hooks/useRequireAuth/useRequireAuth';
import { cn } from '@/libs/utils/utils';
import { useAuthStore } from '@/stores/auth/auth.store';
import { RecognizeDialog } from '../Awards/RecognizeDialog';
import { PostMenuActions } from '../PostMenuActions/PostMenuActions';
import { PostSavePicker } from '../PostSavePicker/PostSavePicker';
import { PostActionsBarSkeleton } from './PostActionsBar.skeleton';
import type { ActionButtonConfig, PostActionsBarProps } from './PostActionsBar.types';
import { postActionsButtonVariants, postActionsCountVariants } from './PostActionsBar.variants';
import { usePostTagCountMode } from './PostTagCountContext';

export function PostActionsBar({
  postId,
  savePostId = postId,
  onTagClick,
  onReplyClick,
  onRepostClick,
  className,
  variant = 'default',
}: PostActionsBarProps) {
  const [recognizeOpen, setRecognizeOpen] = useState(false);
  const currentUser = useAuthStore((state) => state.currentUserPubky);
  const isOwnPost = postId.split(':')[0] === currentUser;
  const ui = useTranslations('PostActionsBar');
  const { postCounts, isLoading: isCountsLoading } = usePostCounts(postId);
  const tagCountMode = usePostTagCountMode();
  const { postDetails } = usePostDetails(postId);
  const { requireAuth } = useRequireAuth();
  const buttonClassName = postActionsButtonVariants({
    variant,
  });
  const countClassName = postActionsCountVariants({
    variant,
  });
  if (isCountsLoading || !postCounts) {
    return <PostActionsBarSkeleton className={className} />;
  }
  const commonButtonProps = {
    variant: 'secondary' as const,
    size: 'sm' as const,
    className: buttonClassName,
  };
  const tagCount = (tagCountMode === 'applications' ? postCounts.tags : postCounts.unique_tags) ?? 0;
  const isCollection = postDetails?.kind === 'collection';
  const actionButtons: ActionButtonConfig[] = [
    {
      id: 'tag',
      icon: Tag,
      count: tagCount,
      onClick: () => onTagClick?.(),
      ariaLabel: ui('tag', { count: tagCount }),
    },
    {
      id: 'reply',
      icon: MessageCircle,
      count: postCounts.replies,
      onClick: () => requireAuth(() => onReplyClick?.()),
      ariaLabel: ui('reply', { count: postCounts.replies }),
    },
    {
      id: 'repost',
      icon: Repeat,
      count: postCounts.reposts,
      onClick: () => requireAuth(() => onRepostClick?.()),
      ariaLabel: ui('repost', { count: postCounts.reposts }),
    },
  ];
  const moreButton = (
    <Button {...commonButtonProps} aria-label={ui('moreOptions')} data-cy="post-more-btn">
      <Ellipsis />
    </Button>
  );
  return (
    <Container overrideDefaults className={cn('flex flex-wrap gap-2', className)}>
      {actionButtons.map(
        ({ id, icon: Icon, count, onClick, ariaLabel, className: btnClassName, iconProps, disabled }) => (
          <Button
            key={id}
            data-cy={`post-${id}-btn`}
            {...commonButtonProps}
            onClick={onClick}
            disabled={disabled}
            className={cn(commonButtonProps.className, btnClassName)}
            aria-label={ariaLabel}
          >
            <Icon {...iconProps} />
            {count !== undefined && (
              <Typography as="span" overrideDefaults className={countClassName}>
                {count}
              </Typography>
            )}
          </Button>
        ),
      )}
      {!isCollection && (
        <PostSavePicker postId={savePostId} buttonClassName={buttonClassName} countClassName={countClassName} />
      )}
      {!isOwnPost && (
        <Button
          {...commonButtonProps}
          aria-label="Recognize contribution"
          title="Recognize contribution"
          onClick={(event) => {
            event.stopPropagation();
            requireAuth(() => setRecognizeOpen(true));
          }}
        >
          <Trophy />
        </Button>
      )}
      <PostMenuActions postId={postId} trigger={moreButton} />
      {recognizeOpen && <RecognizeDialog postId={postId} open onOpenChange={setRecognizeOpen} />}
    </Container>
  );
}
