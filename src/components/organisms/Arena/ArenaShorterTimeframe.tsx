'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/atoms/Button/Button';
import { getArenaTabUrl } from '@/libs/arena/url';
import { TIMEFRAME } from '@/stores/hot/hot.types';

export function ArenaShorterTimeframe() {
  const router = useRouter();
  const searchParams = useSearchParams();
  return (
    <div className="space-y-2">
      <p>Try a shorter timeframe.</p>
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          const params = new URLSearchParams(searchParams.toString());
          params.set('timeframe', TIMEFRAME.THIS_MONTH);
          router.push(getArenaTabUrl('dashboard', params), { scroll: false });
        }}
      >
        Try This month
      </Button>
    </div>
  );
}
