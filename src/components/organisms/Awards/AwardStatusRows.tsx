import { Check, CircleUserRound, EyeOff, Gift, type LucideIcon } from 'lucide-react';
import { badgeById, type BadgeId } from '@/libs/awards/awards';
import { AwardRecipient } from './AwardRecipient';

export interface AwardStatusState {
  status?: 'new' | 'worn' | 'hidden' | 'visible';
  given: boolean;
}

function AwardStatusRow({
  label,
  inactiveLabel,
  active,
  icon: Icon,
  children,
}: {
  label: string;
  inactiveLabel: string;
  active: boolean;
  icon: LucideIcon;
  children?: React.ReactNode;
}) {
  return (
    <span
      className={`flex items-center gap-2 text-sm whitespace-nowrap ${active ? 'text-brand' : 'text-input'}`}
      aria-label={active ? label : inactiveLabel}
    >
      <Icon className="size-5 shrink-0" aria-hidden="true" />
      {active ? label : inactiveLabel}
      {children}
    </span>
  );
}

export function AwardStatusRows({
  badge,
  status,
  given,
  recipient,
  id,
  layout = 'stacked',
}: AwardStatusState & { badge: BadgeId; recipient?: string; id?: string; layout?: 'stacked' | 'inline' }) {
  const achievement = badgeById(badge).source === 'arena';
  return (
    <span
      id={id}
      className={`relative z-10 flex max-w-full min-w-0 ${layout === 'inline' ? 'flex-wrap items-center justify-center gap-x-8 gap-y-2' : 'flex-col items-start gap-2'}`}
    >
      <AwardStatusRow label="Earned" inactiveLabel="Not earned yet" active={!!status} icon={Check}>
        {status === 'new' && <span aria-label="New award" className="size-1.5 rounded-full bg-brand" />}
      </AwardStatusRow>
      <AwardStatusRow label="Wearing" inactiveLabel="Not wearing" active={status === 'worn'} icon={CircleUserRound} />
      {status === 'hidden' && (
        <span aria-label="Hidden" className="flex items-center gap-2 text-sm whitespace-nowrap text-destructive">
          <EyeOff className="size-5 shrink-0" aria-hidden="true" /> Hidden
        </span>
      )}
      {!achievement &&
        (given && recipient ? (
          <AwardRecipient user={recipient} />
        ) : (
          <AwardStatusRow label="Given" inactiveLabel="Not given" active={given} icon={Gift} />
        ))}
    </span>
  );
}
