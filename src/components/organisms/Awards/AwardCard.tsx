'use client';
import { useId } from 'react';
import { badgeById, type BadgeId } from '@/libs/awards/awards';
import { AwardArt } from './AwardArt';
import styles from './Awards.module.css';
import { AwardStatusRows, type AwardStatusState } from './AwardStatusRows';

export function AwardCard({
  badge,
  status,
  given = false,
  unearned = false,
  onClick,
  children,
}: {
  badge: BadgeId;
  status?: AwardStatusState['status'];
  given?: boolean;
  unearned?: boolean;
  onClick: () => void;
  children?: React.ReactNode;
}) {
  const definition = badgeById(badge);
  const statusId = useId();
  return (
    <button
      type="button"
      aria-label={definition.name}
      aria-describedby={statusId}
      className={styles.card}
      onClick={onClick}
    >
      <AwardArt badge={badge} size={168} unearned={unearned} hidden={status === 'hidden'} />
      <span className="relative z-10 text-center text-lg font-bold">{definition.name}</span>
      <AwardStatusRows id={statusId} badge={badge} status={status} given={given} />
      {children}
    </button>
  );
}
