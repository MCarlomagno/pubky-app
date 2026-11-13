'use client';

import { EyeOff, Image as ImageIcon } from 'lucide-react';
import { Image } from '@/atoms/Image/Image';
import { Skeleton } from '@/atoms/Skeleton/Skeleton';
import { usePostDetails } from '@/hooks/usePostDetails/usePostDetails';
import type { RankedArenaIdea } from '@/libs/arena/arena';
import { useArenaPostImages } from './useArenaPostImages';

export function ArenaGraphImagePreview({ idea }: { idea: RankedArenaIdea }) {
  const { postDetails, isLoading } = usePostDetails(idea.id);
  const canPreview = Boolean(postDetails && !postDetails.is_blurred);
  const images = useArenaPostImages(canPreview ? [idea] : []);
  const image = canPreview ? images.get(idea.id) : undefined;
  return (
    <span className="relative block aspect-video w-full overflow-hidden rounded-sm bg-muted" aria-hidden="true">
      {image ? (
        <Image src={image.src} alt="" fill sizes="288px" className="object-cover" />
      ) : isLoading ? (
        <Skeleton className="absolute inset-0 size-full" />
      ) : (
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
          {postDetails?.is_blurred ? <EyeOff className="size-6" /> : <ImageIcon className="size-6" />}
          {postDetails?.is_blurred ? 'Content warning' : 'Image preview'}
        </span>
      )}
    </span>
  );
}
