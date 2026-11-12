'use client';
import { Check, CircleUserRound, EyeOff, Gift } from 'lucide-react';
import { Label } from '@/atoms/Label/Label';
import { Tooltip, TooltipContent, TooltipPortal, TooltipProvider, TooltipTrigger } from '@/atoms/Tooltip/Tooltip';
import { badgeById, type BadgeId } from '@/libs/awards/awards';
import { AwardArt } from './AwardArt';
import styles from './Awards.module.css';

function AwardStatusIndicator({ status }: { status: 'new' | 'worn' | 'hidden' | 'visible' | 'given' }) {
  const label = { new: 'New award', worn: 'Wearing', hidden: 'Hidden', visible: 'Received award', given: 'Given' }[
    status
  ];
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={`flex size-5 items-center justify-center ${status === 'hidden' ? 'text-muted-foreground' : 'text-brand'}`}
          aria-label={label}
        >
          {status === 'new' ? (
            <span className="size-2 rounded-full bg-brand" aria-hidden="true" />
          ) : status === 'worn' ? (
            <CircleUserRound className="size-5" aria-hidden="true" />
          ) : status === 'visible' ? (
            <Check className="size-5" aria-hidden="true" />
          ) : status === 'given' ? (
            <Gift className="size-5" aria-hidden="true" />
          ) : (
            <EyeOff className="size-5" aria-hidden="true" />
          )}
        </span>
      </TooltipTrigger>
      <TooltipPortal>
        <TooltipContent>{label}</TooltipContent>
      </TooltipPortal>
    </Tooltip>
  );
}

export function AwardCard({
  badge,
  status,
  given = false,
  unearned = false,
  showStatus = false,
  onClick,
  children,
}: {
  badge: BadgeId;
  status?: 'new' | 'worn' | 'hidden' | 'visible';
  given?: boolean;
  unearned?: boolean;
  showStatus?: boolean;
  onClick: () => void;
  children?: React.ReactNode;
}) {
  const definition = badgeById(badge);
  return (
    <button type="button" aria-label={definition.name} className={styles.card} onClick={onClick}>
      <AwardArt badge={badge} size={168} unearned={unearned} />
      <span className="relative z-10 flex flex-wrap items-center justify-center gap-2">
        <span className="text-center text-lg font-bold">{definition.name}</span>
        {(status || given) && (
          <TooltipProvider>
            <span className="flex items-center gap-2">
              {status && <AwardStatusIndicator status="visible" />}
              {status && status !== 'visible' && <AwardStatusIndicator status={status} />}
              {given && <AwardStatusIndicator status="given" />}
            </span>
          </TooltipProvider>
        )}
      </span>
      {children}
      {showStatus && status && (
        <Label asChild className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          <span>{status === 'worn' ? 'wearing' : status}</span>
        </Label>
      )}
    </button>
  );
}
