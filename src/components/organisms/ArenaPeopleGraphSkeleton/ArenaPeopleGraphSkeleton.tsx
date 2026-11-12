import { Skeleton } from '@/atoms/Skeleton/Skeleton';
import { ARENA_DASHBOARD_INFLUENTIAL_LIMIT } from '@/libs/arena/dashboard';

const PEOPLE_POSITIONS = [
  { x: 61, y: 17 },
  { x: 20, y: 33 },
  { x: 80, y: 49 },
  { x: 28, y: 73 },
  { x: 65, y: 86 },
];
const TAG_POSITIONS = [
  { x: 27, y: 10 },
  { x: 48, y: 45 },
  { x: 32, y: 56 },
  { x: 76, y: 67 },
];

/** A light, static placeholder while people, profile tags and the force layout load. */
export function ArenaPeopleGraphSkeleton({ count = ARENA_DASHBOARD_INFLUENTIAL_LIMIT }: { count?: number }) {
  const people = PEOPLE_POSITIONS.slice(0, count);
  const tags = TAG_POSITIONS.slice(0, Math.ceil(count * 0.8));
  return (
    <div
      role="status"
      aria-label="Loading people graph"
      aria-busy="true"
      className="relative h-135 w-full overflow-hidden"
    >
      <div aria-hidden="true" className="absolute inset-0">
        <svg className="absolute inset-0 size-full stroke-border" viewBox="0 0 100 100" preserveAspectRatio="none">
          {people.map((person, index) =>
            tags
              .slice(index % 2, (index % 2) + 2)
              .map((tag, tagIndex) => (
                <line
                  key={`${index}-${tagIndex}`}
                  x1={person.x}
                  y1={person.y - 3}
                  x2={tag.x}
                  y2={tag.y}
                  vectorEffect="non-scaling-stroke"
                />
              )),
          )}
        </svg>
        {tags.map((tag, index) => (
          <Skeleton
            key={index}
            className="absolute h-7 w-20 -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${tag.x}%`, top: `${tag.y}%` }}
          />
        ))}
        {people.map((person, index) => (
          <div
            key={index}
            data-graph-person-skeleton
            className="absolute flex w-24 -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2"
            style={{ left: `${person.x}%`, top: `${person.y}%` }}
          >
            <Skeleton className="size-16 rounded-full" />
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-3 w-12" />
          </div>
        ))}
      </div>
    </div>
  );
}
