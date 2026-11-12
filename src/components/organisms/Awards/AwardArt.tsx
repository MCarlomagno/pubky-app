import Image from 'next/image';
import { badgeById, type BadgeId } from '@/libs/awards/awards';

export function AwardArt({
  badge,
  size = 96,
  className = '',
  unearned = false,
}: {
  badge: BadgeId;
  size?: number;
  className?: string;
  unearned?: boolean;
}) {
  return (
    <Image
      src={`/images/awards/${badge}.png`}
      alt={badgeById(badge).name}
      width={size}
      height={size}
      className={`object-contain ${unearned ? 'opacity-50 blur-xs' : ''} ${className}`}
    />
  );
}
