'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import type { UserStreamUser } from '@/hooks/useUserStream/useUserStream.types';
import { useViewportObserver } from '@/hooks/useViewportObserver/useViewportObserver';
import { ARENA_DASHBOARD_INFLUENTIAL_LIMIT, ARENA_DASHBOARD_PRESETS } from '@/libs/arena/dashboard';
import type { ArenaReach } from '@/libs/arena/reach';
import { getArenaUrl } from '@/libs/arena/url';
import { ArenaPeopleGraphSkeleton } from '@/organisms/ArenaPeopleGraphSkeleton/ArenaPeopleGraphSkeleton';

const ArenaPeopleGraph = dynamic(() => import('./ArenaGraph').then((module) => module.ArenaPeopleGraph), {
  ssr: false,
  loading: () => <ArenaPeopleGraphSkeleton />,
});

export function ArenaDashboardPeopleGraph({
  users,
  reach,
  topic = null,
}: {
  users: UserStreamUser[];
  reach: ArenaReach;
  topic?: string | null;
}) {
  const router = useRouter();
  const { ref, isVisible } = useViewportObserver();
  const [activated, setActivated] = useState(false);
  useEffect(() => {
    if (isVisible) setActivated(true);
  }, [isVisible]);
  return (
    <div ref={ref} className="h-135 overflow-hidden">
      {activated || isVisible ? (
        <ArenaPeopleGraph
          key={JSON.stringify([reach, topic])}
          embedded
          loadingFallback={
            <ArenaPeopleGraphSkeleton count={Math.min(users.length, ARENA_DASHBOARD_INFLUENTIAL_LIMIT)} />
          }
          users={users}
          metric="popular"
          topic={topic}
          renderLimit={ARENA_DASHBOARD_INFLUENTIAL_LIMIT}
          onSelect={() => {}}
          onTopic={(topic) =>
            router.push(getArenaUrl({ ...ARENA_DASHBOARD_PRESETS.followed, view: 'graph', topic, reach }))
          }
        />
      ) : (
        <ArenaPeopleGraphSkeleton count={Math.min(users.length, ARENA_DASHBOARD_INFLUENTIAL_LIMIT)} />
      )}
    </div>
  );
}
