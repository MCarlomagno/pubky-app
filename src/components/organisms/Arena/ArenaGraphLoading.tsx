'use client';

import { useRef } from 'react';
import { Spinner } from '@/atoms/Spinner/Spinner';
import { cn } from '@/libs/utils/utils';
import { useArenaGraphHeight } from './useArenaGraphHeight';

export function ArenaGraphLoading({ embedded = false }: { embedded?: boolean }) {
  const container = useRef<HTMLDivElement>(null);
  const height = useArenaGraphHeight(container, embedded);
  return (
    <div
      ref={container}
      style={{ height }}
      className={cn(
        'flex items-center justify-center',
        embedded ? 'h-full' : 'h-[650px] rounded-xl bg-background lg:rounded-br-[2.5rem]',
      )}
      aria-busy="true"
    >
      <Spinner aria-label="Loading graph" />
    </div>
  );
}
