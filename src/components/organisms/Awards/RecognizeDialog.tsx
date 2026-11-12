'use client';

import { useState } from 'react';
import { Button } from '@/atoms/Button/Button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/atoms/Dialog/Dialog';
import { badgeById, type BadgeId } from '@/libs/awards/awards';
import { AwardArt } from './AwardArt';
import { RecognizeForm } from './RecognizeForm';

export function RecognizeDialog({
  postId,
  open,
  onOpenChange,
}: {
  postId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [sentBadge, setSentBadge] = useState<BadgeId>();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-3xl" onClick={(event) => event.stopPropagation()}>
        <DialogHeader>
          <DialogTitle>{sentBadge ? 'Award sent' : 'Recognize contribution'}</DialogTitle>
        </DialogHeader>
        {sentBadge ? (
          <div className="flex flex-col items-center gap-4 py-4 text-center" role="status">
            <AwardArt badge={sentBadge} size={180} />
            <p className="text-lg font-semibold">{badgeById(sentBadge).name}</p>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Done
            </Button>
          </div>
        ) : (
          <RecognizeForm postId={postId} onComplete={setSentBadge} />
        )}
      </DialogContent>
    </Dialog>
  );
}
