import { createHash } from 'node:crypto';
import { Client, Pubky } from '@synonymdev/pubky';
import { listPrefix, parseUri } from 'pubky-social-specs';
import { z } from 'zod';
import { getPkarrRelays, getTestnet } from '@/config/network';
import { getNexusUrl, NEXUS_API_VERSION, NEXUS_STREAM_MAX_LIMIT } from '@/config/nexus';
import {
  type AchievementProgress,
  AWARD_CHECK_INTERVAL_MS,
  AWARD_ROOT,
  type AwardCommand,
  type AwardReceipt,
  badgeById,
  commandSchema,
  explorerEvidence,
  postIdSchema,
} from '@/libs/awards/awards';
import { ServerErrorCode } from '@/libs/error/error.codes';
import { Err } from '@/libs/error/error.factories';
import { ErrorService } from '@/libs/error/error.types';
import { isPostDeleted } from '@/libs/utils/utils';
import { parseCompositeId } from '@/models/models.utils';
import { readResponseBody } from '@/services/nextjs/nextjs.utils';
import { type NexusPostWire, type NexusUserCounts } from '@/services/nexus/nexus.types';
import { awardConflict, type AwardStore } from './store';

let pubky: Pubky | undefined;
export async function readCommand(user: string, id: string): Promise<AwardCommand> {
  pubky ??= getTestnet()
    ? await Pubky.testnet()
    : Pubky.withClient(new Client({ pkarr: { relays: getPkarrRelays() } }));
  // Only a validated key + UUID enter this URL; never follow a caller-supplied URL.
  const deadline = Date.now() + 15000;
  let expired = false;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const response = await Promise.race([
    pubky.publicStorage.get(`pubky://${user}${AWARD_ROOT}/commands/${id}.json`).then((response) => {
      // The SDK has no AbortSignal parameter. Cancel a response that arrives after our deadline.
      if (expired) void response.body?.cancel().catch(() => {});
      return response;
    }),
    new Promise<never>((_, reject) => {
      timeout = setTimeout(() => {
        expired = true;
        reject(awardConflict('Your homeserver is taking too long. Please retry.'));
      }, 15000);
    }),
  ]).finally(() => clearTimeout(timeout));
  if (!response.ok) {
    void response.body?.cancel().catch(() => {});
    throw awardConflict('Your homeserver record is not available yet. Retry in a moment.');
  }
  const result = await readResponseBody(response, { maxBytes: 8192, timeoutMs: Math.max(0, deadline - Date.now()) });
  if (!result.ok) {
    throw awardConflict(
      result.reason === 'body_too_large'
        ? 'The award record is too large.'
        : 'Your homeserver record could not be read in time. Please retry.',
    );
  }
  const command = commandSchema.parse(JSON.parse(result.body));
  if (command.id !== id) throw awardConflict('The award record does not match.');
  if (Math.abs(Date.now() - command.createdAt) > 10 * 60_000)
    throw awardConflict('This request expired. Please try again.');
  return command;
}
async function nexus<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${getNexusUrl().replace(/\/$/, '')}/${path}`, {
    ...init,
    cache: 'no-store',
    signal: init?.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
  });
  if (!response.ok) throw awardConflict('Activity could not be verified. Try again when Nexus is available.');
  return response.json();
}
function incompleteActivity() {
  return Err.server(ServerErrorCode.SERVICE_UNAVAILABLE, 'Activity could not be fully verified. Please try again.', {
    service: ErrorService.Nexus,
    operation: 'verifyAutomaticAwards',
  });
}

const keyPage = z.object({
  post_keys: z.array(postIdSchema).max(NEXUS_STREAM_MAX_LIMIT),
  last_post_score: z.number().finite().nullable(),
});
function fromUri(uri: string): string | null {
  try {
    const parsed = parseUri(uri);
    if (parsed.kind === 'post' && parsed.root === 'public') return `${parsed.owner}:${parsed.id}`;
    if (
      parsed.kind === 'foreign' &&
      parsed.root === 'public' &&
      parsed.rest.length === 2 &&
      parsed.rest[0] === 'posts' &&
      uri === `${listPrefix(parsed.owner, 'legacy')}posts/${parsed.rest[1]}`
    ) {
      const id = `${parsed.owner}:${parsed.rest[1]}`;
      return postIdSchema.safeParse(id).success ? id : null;
    }
  } catch {
    // A malformed or unrelated URI cannot be evidence of a contribution.
  }
  return null;
}
async function* keyPages(source: string, user: string, signal: AbortSignal, postId?: string) {
  const query = new URLSearchParams({
    source,
    author_id: user,
    sorting: 'timeline',
    limit: String(NEXUS_STREAM_MAX_LIMIT),
  });
  if (postId) query.set('post_id', postId);
  let cursor: number | undefined;
  const seen = new Set<string>();
  while (true) {
    signal.throwIfAborted();
    if (cursor !== undefined) query.set('start', String(cursor));
    const parsed = keyPage.safeParse(
      await nexus<unknown>(`${NEXUS_API_VERSION}/stream/posts/keys?${query}`, { signal }),
    );
    if (!parsed.success) throw incompleteActivity();
    const { post_keys: ids, last_post_score: next } = parsed.data;
    const more = ids.length === NEXUS_STREAM_MAX_LIMIT;
    if (more && (next === null || (cursor !== undefined && next >= cursor))) throw incompleteActivity();
    const fresh = ids.filter((id) => {
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
    if (more && !fresh.length) throw incompleteActivity();
    if (fresh.length) yield fresh;
    if (!more) return;
    cursor = next!;
  }
}
async function views(ids: string[], signal?: AbortSignal): Promise<NexusPostWire[]> {
  if (!ids.length) return [];
  const posts = await nexus<NexusPostWire[]>(`${NEXUS_API_VERSION}/stream/posts/by_ids`, {
    signal,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ post_ids: ids, include_attachment_metadata: false }),
  });
  const byId = new Map(posts.map((post) => [fromUri(post.details.uri), post]));
  // Missing hydration is an incomplete check, not evidence of zero activity.
  if (ids.some((id) => !byId.has(id))) throw incompleteActivity();
  return ids.map((id) => byId.get(id)!);
}
export async function verifyRecognition(
  user: string,
  command: Extract<AwardCommand, { action: 'recognize' }>,
): Promise<AwardReceipt[]> {
  const [recipient, postId] = command.postId.split(':');
  if (recipient === user) throw awardConflict('You cannot recognize your own contribution.');
  const post = await nexus<NexusPostWire>(`${NEXUS_API_VERSION}/post/${recipient}/${postId}`);
  if (isPostDeleted(post.details) || post.details.author !== recipient || fromUri(post.details.uri) !== command.postId)
    throw awardConflict('The contribution is no longer available.');
  return [
    {
      version: 1,
      id: command.id,
      badge: command.recognition.badge,
      source: 'user',
      method: 'user',
      issuer: user,
      recipient,
      postId: command.postId,
      reason: command.recognition.reason,
      artifact: command.recognition.artifact || undefined,
      issuedAt: Date.now(),
      definitionVersion: 1,
    },
  ];
}
export async function verifyAutomatic(
  user: string,
  ledger: AwardStore,
): Promise<{ receipts: AwardReceipt[]; progress: AchievementProgress }> {
  const signal = AbortSignal.timeout(60000);
  const state = await ledger.snapshot(user);
  if (state.progress && state.checkedAt && Date.now() - state.checkedAt < AWARD_CHECK_INTERVAL_MS)
    throw awardConflict('Activity was checked recently. You can check again after one hour.');
  const earned = new Set(state.awards.filter((a) => a.source === 'arena').map((a) => a.badge));
  const progress: AchievementProgress = {
    contender: earned.has('contender') ? { posts: 3, replies: 3, tags: 3 } : { posts: 0, replies: 0, tags: 0 },
    'conversation-starter': earned.has('conversation-starter') ? 5 : 0,
    explorer: earned.has('explorer') ? 5 : 0,
  };
  if (earned.size === 3) return { receipts: [], progress };
  const receipts: AwardReceipt[] = [];
  if (!earned.has('contender')) {
    const counts = await nexus<NexusUserCounts>(`${NEXUS_API_VERSION}/user/${user}/counts`, { signal });
    if (!Number.isFinite(counts.tagged) || counts.tagged < 0) throw incompleteActivity();
    progress.contender.tags = Math.min(3, counts.tagged);
  }
  function add(badge: 'contender' | 'conversation-starter' | 'explorer', evidence: string[]) {
    if (earned.has(badge)) return;
    earned.add(badge);
    receipts.push({
      version: 1,
      id: `auto-${createHash('sha256').update(`${ledger.issuer}:${user}:${badge}`).digest('hex').slice(0, 40)}`,
      badge,
      source: 'arena',
      method: 'automatic',
      issuer: ledger.issuer,
      recipient: user,
      reason: badgeById(badge).achievement,
      issuedAt: Date.now(),
      evidence,
      definitionVersion: 1,
    });
  }
  async function checkCatalyst(originals: NexusPostWire[]) {
    // Prioritize likely qualifiers within this page; continue older pages if needed.
    const candidates = originals
      .filter((p) => p.counts.replies > progress['conversation-starter'])
      .sort((a, b) => b.counts.replies - a.counts.replies);
    for (const post of candidates) {
      if (earned.has('conversation-starter')) return;
      const id = fromUri(post.details.uri)!;
      const responders = new Set<string>();
      for await (const replies of keyPages('post_replies', user, signal, parseCompositeId(id).id)) {
        for (const key of replies) {
          const author = parseCompositeId(key).pubky;
          if (author !== user) responders.add(author);
          if (responders.size >= 5) break;
        }
        if (responders.size >= 5) break;
      }
      progress['conversation-starter'] = Math.max(progress['conversation-starter'], Math.min(5, responders.size));
      if (responders.size >= 5) {
        add('conversation-starter', [id, ...[...responders].slice(0, 5)]);
        return;
      }
    }
  }
  const conversations = new Map<string, string[]>();
  const cache = new Map<string, NexusPostWire>();
  async function checkExplorer(replies: NexusPostWire[]) {
    for (const reply of replies) {
      if (earned.has('explorer')) return;
      let parent = reply.relationships.replied;
      const visited = new Set<string>();
      while (parent) {
        signal.throwIfAborted();
        const id = fromUri(parent);
        if (!id || visited.has(id)) break;
        visited.add(id);
        let root = cache.get(id);
        if (!root) {
          const { pubky, id: postId } = parseCompositeId(id);
          root = await nexus<NexusPostWire>(`${NEXUS_API_VERSION}/post/${pubky}/${postId}`, { signal });
          cache.set(id, root);
        }
        if (isPostDeleted(root.details)) break;
        if (!root.relationships.replied) {
          conversations.set(
            id,
            root.tags.map((tag) => tag.label),
          );
          break;
        }
        parent = root.relationships.replied;
      }
      const evidence = explorerEvidence(conversations);
      progress.explorer = Math.min(5, evidence.length);
      if (evidence.length >= 5) {
        add('explorer', evidence.slice(0, 5));
        return;
      }
    }
  }
  const originalEvidence = new Set<string>();
  const replyEvidence = new Set<string>();
  const histories = [
    {
      pages: keyPages('author', user, signal),
      done: false,
      needed: () => !earned.has('conversation-starter') || (!earned.has('contender') && progress.contender.posts < 3),
    },
    {
      pages: keyPages('author_replies', user, signal),
      done: false,
      needed: () => !earned.has('explorer') || (!earned.has('contender') && progress.contender.replies < 3),
    },
  ];
  // Interleave posts and replies so recent evidence can satisfy every milestone
  // before fetching older history. Each request stays within Nexus's page limit.
  while (histories.some((history) => !history.done && history.needed())) {
    const pages = await Promise.all(
      histories.map(async (history) => {
        if (history.done || !history.needed()) return [];
        const page = await history.pages.next();
        history.done = Boolean(page.done);
        return page.done ? [] : views(page.value, signal);
      }),
    );
    const posts = pages.flat();
    for (const post of posts) cache.set(fromUri(post.details.uri)!, post);
    const own = posts.filter((post) => post.details.author === user && !isPostDeleted(post.details));
    const originals = own.filter(
      (post) => post.details.kind !== 'collection' && !post.relationships.replied && !post.relationships.reposted,
    );
    const replies = own.filter((post) => !!post.relationships.replied);
    if (!earned.has('contender')) {
      for (const post of originals) if (originalEvidence.size < 3) originalEvidence.add(post.details.uri);
      for (const post of replies) if (replyEvidence.size < 3) replyEvidence.add(post.details.uri);
      progress.contender.posts = originalEvidence.size;
      progress.contender.replies = replyEvidence.size;
      if (originalEvidence.size >= 3 && replyEvidence.size >= 3 && progress.contender.tags >= 3)
        add('contender', [...originalEvidence, ...replyEvidence, `tags-applied:${progress.contender.tags}`]);
    }
    if (!earned.has('conversation-starter')) await checkCatalyst(originals);
    if (!earned.has('explorer')) await checkExplorer(replies);
  }
  return { receipts, progress };
}
