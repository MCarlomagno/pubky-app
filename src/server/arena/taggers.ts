import { z } from 'zod';
import { NEXUS_API_VERSION } from '@/config/nexus';
import type { ArenaContributor } from '@/libs/arena/dashboard';

const PAGE_SIZE = 100;
const tagPage = z
  .array(
    z.object({
      label: z.string(),
      taggers: z.array(z.string().min(1)),
      taggers_count: z.number().int().nonnegative(),
    }),
  )
  .max(PAGE_SIZE);
const taggerPage = z.object({ users: z.array(z.string().min(1)).max(PAGE_SIZE) });
type Tags = z.infer<typeof tagPage>;

function attributeTags(tags: Tags, total: number): ArenaContributor[] | null {
  if (new Set(tags.map(({ label }) => label)).size !== tags.length) return null;
  const counts = new Map<string, number>();
  let attributed = 0;
  for (const tag of tags) {
    const ids = new Set(tag.taggers);
    if (ids.size !== tag.taggers_count) return null;
    for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
    attributed += ids.size;
  }
  return attributed === total ? [...counts].map(([id, count]) => ({ id, count })) : null;
}

/** Reuse the post's tag preview, fetching only when it cannot account for every application. */
export async function resolveArenaPostTaggers({
  author,
  postId,
  total,
  preview,
  request,
  onLabels,
}: {
  author: string;
  postId: string;
  total: number;
  preview: unknown;
  request: (path: string) => Promise<unknown>;
  onLabels?: (labels: string[]) => void;
}): Promise<ArenaContributor[] | null> {
  function reportLabels(tags: Tags) {
    const labels = [...new Set(tags.map(({ label }) => label))];
    if (labels.length === tags.length && tags.reduce((sum, tag) => sum + tag.taggers_count, 0) === total)
      onLabels?.(labels);
  }
  if (!total) {
    onLabels?.([]);
    return [];
  }
  const seed = tagPage.safeParse(preview);
  if (seed.success) reportLabels(seed.data);
  const attributed = seed.success ? attributeTags(seed.data, total) : null;
  if (attributed) return attributed;

  const path = `${NEXUS_API_VERSION}/post/${encodeURIComponent(author)}/${encodeURIComponent(postId)}`;
  const tags: Tags = [];
  // The caller also bounds requests and elapsed time across the entire snapshot.
  for (let skip = 0; skip < 10_000; skip += PAGE_SIZE) {
    const page = tagPage.safeParse(
      await request(`${path}/tags?limit_tags=${PAGE_SIZE}&limit_taggers=${PAGE_SIZE}&skip_tags=${skip}`),
    );
    if (!page.success) return null;
    tags.push(...page.data);
    if (page.data.length < PAGE_SIZE) break;
    if (tags.reduce((count, tag) => count + tag.taggers_count, 0) >= total) break;
  }
  reportLabels(tags);
  for (const tag of tags) {
    if (new Set(tag.taggers).size === tag.taggers_count) continue;
    const ids = new Set<string>();
    for (let skip = 0; skip < tag.taggers_count && skip < 10_000; skip += PAGE_SIZE) {
      const page = taggerPage.safeParse(
        await request(`${path}/taggers/${encodeURIComponent(tag.label)}?limit=${PAGE_SIZE}&skip=${skip}`),
      );
      if (!page.success) return null;
      page.data.users.forEach((id) => ids.add(id));
      if (page.data.users.length < PAGE_SIZE) break;
    }
    tag.taggers = [...ids];
  }
  return attributeTags(tags, total);
}
