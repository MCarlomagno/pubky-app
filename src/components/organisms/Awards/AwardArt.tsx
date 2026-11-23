import Image from 'next/image';
import { badgeById, type BadgeId } from '@/libs/awards/awards';

export const AWARD_ART_SIZES = { gallery: 168, detail: 330 } as const;

export function AwardArt({
  badge,
  size = 96,
  className = '',
  unearned = false,
  hidden = false,
}: {
  badge: BadgeId;
  size?: number;
  className?: string;
  unearned?: boolean;
  hidden?: boolean;
}) {
  return (
    <Image
      src={`/images/awards/${badge}.png`}
      alt={badgeById(badge).name}
      width={size}
      height={size}
      className={`object-contain ${unearned || hidden ? 'opacity-50' : ''} ${unearned ? 'blur-xs' : ''} ${className}`}
    />
  );
}
