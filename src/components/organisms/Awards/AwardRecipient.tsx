'use client';
import { Gift } from 'lucide-react';
import { useUserProfile } from '@/hooks/useUserProfile/useUserProfile';

export function AwardRecipient({ user }: { user: string }) {
  const { profile } = useUserProfile(user);
  const label = `Given to ${profile?.name || `${user.slice(0, 8)}…`}`;
  return (
    <span className="flex max-w-full min-w-0 items-start gap-2 text-left text-sm text-brand" aria-label={label}>
      <Gift className="size-5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 wrap-anywhere">{label}</span>
    </span>
  );
}
