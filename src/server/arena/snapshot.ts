import { unstable_cache } from 'next/cache';
import { z } from 'zod';
import { getNexusUrl, NEXUS_API_VERSION, NEXUS_STREAM_MAX_LIMIT } from '@/config/nexus';
import {
  ARENA_SNAPSHOT_VERSION,
  type ArenaSnapshot,
  type ArenaSnapshotIdea,
  type ArenaSnapshotTimeframe,
  getArenaSnapshotStart,
} from '@/libs/arena/dashboard';
import type { ArenaSnapshotScope } from '@/libs/arena/reach';
import { ServerErrorCode, ValidationErrorCode } from '@/libs/error/error.codes';
import { Err } from '@/libs/error/error.factories';
import { httpResponseToError, safeFetch } from '@/libs/error/error.http';
import { ErrorService } from '@/libs/error/error.types';
import { buildCompositeId, parseCompositeId } from '@/models/models.utils';
import { toLocalPostKindFromNexus } from '@/pipes/post/post.kind';
import { readResponseBody } from '@/services/nextjs/nextjs.utils';
import { TIMEFRAME } from '@/stores/hot/hot.types';
import { resolveArenaPostTaggers } from './taggers';

// Work budgets, never a truncated leaderboard: exceeding either fails the refresh.
const MAX_PAGES = 100;
const REFRESH_BUDGET_MS = 25_000;
const CACHE_SECONDS = 15 * 60;
const MAX_TAG_REQUESTS = 100;
const MAX_REPLY_REQUESTS = 250;
const operation = 'fetchArenaSnapshot';
const keyPage = z.object({
  post_keys: z.array(z.string()).max(NEXUS_STREAM_MAX_LIMIT),
  last_post_score: z.number().finite().nullable(),
});
const count = z.number().finite().nonnegative();
const postPage = z
  .array(
    z.object({
      details: z.object({
        author: z.string(),
        id: z.string(),
        kind: z.string(),
        lock: z.string().nullish(),
        indexed_at: z.number().finite(),
        deleted: z.boolean().optional(),
        content: z.string(),
      }),
      counts: z.object({ unique_tags: count, tags: count, replies: count, reposts: count }),
      tags: z.unknown().optional(),
      relationships: z.object({ reposted: z.string().min(1).nullable() }).optional(),
    }),
  )
  .max(NEXUS_STREAM_MAX_LIMIT);

function incomplete() {
  return Err.server(ServerErrorCode.SERVICE_UNAVAILABLE, 'Rankings could not be refreshed.', {
    service: ErrorService.Nexus,
    operation,
  });
}

/** One bounded scan of public ranking metadata. Only complete scans enter the shared cache. */
export async function scanArenaSnapshot(
  baseUrl: string,
  now = Date.now(),
  timeframe: ArenaSnapshotTimeframe = TIMEFRAME.THIS_WEEK,
  scope?: ArenaSnapshotScope,
  topic: string | null = null,
): Promise<ArenaSnapshot> {
  if (timeframe === TIMEFRAME.ALL_TIME && !topic?.trim()) {
    throw Err.validation(ValidationErrorCode.MISSING_FIELD, 'Select a tag to view all-time rankings.', {
      service: ErrorService.Nexus,
      operation,
    });
  }
  const start = getArenaSnapshotStart(timeframe, now);
  const signal = AbortSignal.timeout(REFRESH_BUDGET_MS);
  const deadline = Date.now() + REFRESH_BUDGET_MS;
  const ideas = new Map<string, ArenaSnapshotIdea>();
  const tagPreviews = new Map<string, { author: string; postId: string; preview: unknown }>();
  let cursor = now + 1;
  async function request(path: string, init?: RequestInit): Promise<unknown> {
    const url = `${baseUrl}/${path}`;
    const response = await safeFetch(
      url,
      { ...init, signal, cache: 'no-store', redirect: 'error' },
      ErrorService.Nexus,
      operation,
    );
    if (!response.ok) throw httpResponseToError(response, ErrorService.Nexus, operation, url);
    const body = await readResponseBody(response, {
      maxBytes: 8 * 1024 * 1024,
      timeoutMs: Math.max(1, deadline - Date.now()),
    });
    if (!body.ok) throw incomplete();
    try {
      return JSON.parse(body.body);
    } catch {
      throw incomplete();
    }
  }
  async function completeSnapshot(): Promise<ArenaSnapshot> {
    const posts = [...ideas.values()];
    let next = 0;
    let tagRequests = 0;
    let replyRequests = 0;
    await Promise.all(
      Array.from({ length: Math.min(4, posts.length) }, async () => {
        while (next < posts.length) {
          const idea = posts[next++];
          const preview = tagPreviews.get(idea.id)!;
          try {
            idea.taggers = await resolveArenaPostTaggers({
              ...preview,
              total: idea.taggings,
              onLabels: (labels) => {
                idea.tagLabels = labels;
              },
              request: (path) => {
                if (tagRequests >= MAX_TAG_REQUESTS || Date.now() >= deadline) return Promise.resolve(null);
                tagRequests++;
                return request(path);
              },
            });
          } catch {
            // Attribution is optional: retain the complete post rankings and totals on failure.
            idea.taggers = null;
          }
          idea.repliers = [];
          if (!idea.replies) continue;
          try {
            const replies = new Set<string>();
            let cursor = now + 1;
            while (true) {
              if (replyRequests >= MAX_REPLY_REQUESTS || Date.now() >= deadline) {
                idea.repliers = null;
                break;
              }
              replyRequests++;
              const params = new URLSearchParams({
                source: 'post_replies',
                author_id: preview.author,
                post_id: preview.postId,
                sorting: 'timeline',
                limit: String(NEXUS_STREAM_MAX_LIMIT),
                start: String(cursor),
                end: String(start),
              });
              const page = keyPage.safeParse(await request(`${NEXUS_API_VERSION}/stream/posts/keys?${params}`));
              if (!page.success) {
                idea.repliers = null;
                break;
              }
              page.data.post_keys.forEach((id) => replies.add(id));
              if (page.data.post_keys.length < NEXUS_STREAM_MAX_LIMIT) {
                const counts = new Map<string, number>();
                for (const id of replies) {
                  const { pubky } = parseCompositeId(id);
                  counts.set(pubky, (counts.get(pubky) ?? 0) + 1);
                }
                idea.repliers = [...counts].map(([id, count]) => ({ id, count }));
                break;
              }
              if (page.data.last_post_score === null || page.data.last_post_score >= cursor) {
                idea.repliers = null;
                break;
              }
              cursor = page.data.last_post_score;
            }
          } catch {
            idea.repliers = null;
          }
        }
      }),
    );
    return { generatedAt: now, ideas: posts };
  }
  for (let page = 0; page < MAX_PAGES && Date.now() < deadline; page++) {
    const params = new URLSearchParams({
      source: scope?.reach === 'network' ? 'wot' : (scope?.reach ?? 'all'),
      sorting: 'timeline',
      limit: String(NEXUS_STREAM_MAX_LIMIT),
      start: String(cursor),
      end: String(start),
    });
    if (scope) params.set('observer_id', scope.observerId);
    if (topic) params.set('tags', topic);
    const parsedKeys = keyPage.safeParse(await request(`${NEXUS_API_VERSION}/stream/posts/keys?${params}`));
    if (!parsedKeys.success) throw incomplete();
    const keys = parsedKeys.data;
    if (keys.post_keys.length === 0) return completeSnapshot();
    const parsedPosts = postPage.safeParse(
      await request(`${NEXUS_API_VERSION}/stream/posts/by_ids`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ post_ids: keys.post_keys, include_attachment_metadata: false }),
      }),
    );
    if (!parsedPosts.success) throw incomplete();
    const returned = new Set(
      parsedPosts.data.map(({ details }) => buildCompositeId({ pubky: details.author, id: details.id })),
    );
    if (keys.post_keys.some((id) => !returned.has(id))) throw incomplete();
    for (const { details, counts, tags, relationships } of parsedPosts.data) {
      if (details.indexed_at < start || details.indexed_at > now) continue;
      if (details.deleted || details.content === '[DELETED]' || details.kind === 'collection') continue;
      const id = buildCompositeId({ pubky: details.author, id: details.id });
      if (!keys.post_keys.includes(id)) continue;
      tagPreviews.set(id, { author: details.author, postId: details.id, preview: tags });
      ideas.set(id, {
        id,
        author: details.author,
        kind: toLocalPostKindFromNexus(details.kind),
        lock: details.lock ?? null,
        indexedAt: details.indexed_at,
        tags: counts.unique_tags,
        taggings: counts.tags,
        replies: counts.replies,
        reposts: counts.reposts,
        isRepost: relationships ? relationships.reposted !== null : undefined,
        preview: '',
        replyTo: null,
      });
    }
    if (keys.post_keys.length < NEXUS_STREAM_MAX_LIMIT) return completeSnapshot();
    if (keys.last_post_score === null || keys.last_post_score >= cursor) throw incomplete();
    cursor = keys.last_post_score;
  }
  throw incomplete();
}

// Coalesce cold requests in this worker; Next's Data Cache shares successful results
// across requests/deployments and retains the last good result on failed revalidation.
const pending = new Map<string, Promise<ArenaSnapshot>>();
const failures = new Map<string, { until: number; error: unknown }>();
const cachedSnapshot = unstable_cache(
  async (
    baseUrl: string,
    timeframe: ArenaSnapshotTimeframe,
    scope?: ArenaSnapshotScope,
    topic: string | null = null,
  ) => {
    const cacheKey = JSON.stringify([baseUrl, timeframe, scope, topic]);
    for (const [key, failure] of failures) {
      if (failure.until <= Date.now()) failures.delete(key);
    }
    const failure = failures.get(cacheKey);
    if (failure && failure.until > Date.now()) throw failure.error;
    const existing = pending.get(cacheKey);
    if (existing) return existing;
    const request = scanArenaSnapshot(baseUrl, Date.now(), timeframe, scope, topic)
      .catch((error: unknown) => {
        failures.set(cacheKey, { until: Date.now() + 60_000, error });
        throw error;
      })
      .finally(() => pending.delete(cacheKey));
    pending.set(cacheKey, request);
    return request;
  },
  [`arena-snapshot-v${ARENA_SNAPSHOT_VERSION}`],
  { revalidate: CACHE_SECONDS },
);

export function getArenaSnapshot(
  timeframe: ArenaSnapshotTimeframe = TIMEFRAME.THIS_WEEK,
  scope?: ArenaSnapshotScope,
  topic: string | null = null,
) {
  return cachedSnapshot(getNexusUrl(), timeframe, scope, topic);
}
