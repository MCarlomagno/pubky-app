'use client';

import { Button } from '@/atoms/Button/Button';
import { Progress } from '@/atoms/Progress/Progress';
import type { useAwards } from '@/hooks/useAwards/useAwards';
import type { BadgeId } from '@/libs/awards/awards';

export function AwardProgress({ badge, awards }: { badge: BadgeId; awards: ReturnType<typeof useAwards> }) {
  const progress = awards.state?.progress;
  const checking = awards.busy || awards.pending;
  if (!progress)
    return (
      <div className="space-y-2 text-sm text-muted-foreground">
        <p role="status">{checking ? 'Checking your progress…' : 'Check your activity to see your progress.'}</p>
        {!checking && (
          <Button size="sm" variant="outline" disabled={!awards.canCheck} onClick={() => void awards.check()}>
            Check progress
          </Button>
        )}
      </div>
    );
  const rows =
    badge === 'contender'
      ? [
          { label: 'Original posts', count: progress.contender.posts, goal: 3 },
          { label: 'Replies', count: progress.contender.replies, goal: 3 },
          { label: 'Tags applied', count: progress.contender.tags, goal: 3 },
        ]
      : badge === 'conversation-starter'
        ? [{ label: 'People who replied', count: progress['conversation-starter'], goal: 5 }]
        : [{ label: 'Conversations with different topics', count: progress.explorer, goal: 5 }];
  return (
    <div className="mx-auto w-full max-w-sm space-y-4 pt-2">
      {rows.map(({ label, count, goal }) => {
        const current = Math.min(goal, Math.max(0, count));
        return (
          <div key={label} className="space-y-2">
            <div className="flex items-center justify-between gap-4 text-sm">
              <span className="text-left text-muted-foreground">{label}</span>
              <span className="shrink-0 tabular-nums">
                {current} of {goal}
              </span>
            </div>
            <Progress value={(current / goal) * 100} aria-label={label} aria-valuetext={`${current} of ${goal}`} />
          </div>
        );
      })}
      <p className="text-xs text-muted-foreground">Based on your latest activity check.</p>
    </div>
  );
}
