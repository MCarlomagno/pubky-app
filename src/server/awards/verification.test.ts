// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { buildUri } from 'pubky-social-specs';
import { fakeOwner } from 'pubky-social-specs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type AwardCommand } from '@/libs/awards/awards';
import { AwardLedger } from './ledger';
import { readCommand, verifyAutomatic, verifyRecognition } from './verification';

const sdk = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@synonymdev/pubky', () => ({
  Client: class {},
  Pubky: { testnet: async () => ({ publicStorage: sdk }), withClient: () => ({ publicStorage: sdk }) },
}));
vi.mock('@/libs/error/error.factories', () => ({
  Err: { client: (_: string, message: string) => ({ message }), server: (_: string, message: string) => ({ message }) },
}));
const user = fakeOwner(1),
  recipient = fakeOwner(2);
const uri = (owner: string, id: string) => `pubky://${owner}/pub/pubky.app/posts/${id}`;
let ledger: AwardLedger;
beforeEach(() => {
  ledger = new AwardLedger(':memory:');
});
afterEach(() => {
  ledger.db.close();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
describe('homeserver proof', () => {
  it('stops reading at 8 KiB of bytes and cancels without waiting for remote cleanup', async () => {
    const cancel = vi.fn(() => new Promise<void>(() => {}));
    sdk.get.mockResolvedValue(
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode('é'.repeat(4097)));
          },
          cancel,
        }),
      ),
    );
    await expect(readCommand(user, randomUUID())).rejects.toMatchObject({ message: 'The award record is too large.' });
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('includes header time in the body deadline and cancels a stalled body', async () => {
    vi.useFakeTimers();
    const cancel = vi.fn();
    sdk.get.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          setTimeout(() => resolve(new Response(new ReadableStream({ cancel }))), 10000);
        }),
    );
    const result = expect(readCommand(user, randomUUID())).rejects.toMatchObject({
      message: 'Your homeserver record could not be read in time. Please retry.',
    });
    await vi.advanceTimersByTimeAsync(15000);
    await result;
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('cancels a response arriving after the header deadline', async () => {
    vi.useFakeTimers();
    const cancel = vi.fn();
    sdk.get.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          setTimeout(() => resolve(new Response(new ReadableStream({ cancel }))), 16000);
        }),
    );
    const result = expect(readCommand(user, randomUUID())).rejects.toBeDefined();
    await vi.advanceTimersByTimeAsync(16000);
    await result;
    expect(cancel).toHaveBeenCalledOnce();
  });
  it('only reads the exact owner/command path; rejects mismatch and expired proof', async () => {
    const id = randomUUID();
    const command = { version: 1, id, createdAt: Date.now(), action: 'check' };
    sdk.get.mockResolvedValue(new Response(JSON.stringify(command)));
    expect(await readCommand(user, id)).toEqual(command);
    expect(sdk.get).toHaveBeenCalledWith(`pubky://${user}/pub/pubky.app/awards/arena/v1/commands/${id}.json`);
    sdk.get.mockResolvedValue(new Response(JSON.stringify({ ...command, id: randomUUID() })));
    await expect(readCommand(user, id)).rejects.toBeDefined();
    sdk.get.mockResolvedValue(new Response(JSON.stringify({ ...command, createdAt: Date.now() - 11 * 60000 })));
    await expect(readCommand(user, id)).rejects.toBeDefined();
  });
  it('rejects unsupported versions and attempts to manually issue an automatic badge', async () => {
    const id = randomUUID();
    sdk.get.mockResolvedValue(new Response(JSON.stringify({ version: 2, id, createdAt: Date.now(), action: 'check' })));
    await expect(readCommand(user, id)).rejects.toBeDefined();
    sdk.get.mockResolvedValue(
      new Response(
        JSON.stringify({
          version: 1,
          id,
          createdAt: Date.now(),
          action: 'recognize',
          postId: `${recipient}:p1`,
          recognition: { badge: 'contender', reason: 'Give me the platform badge.', artifact: '' },
        }),
      ),
    );
    await expect(readCommand(user, id)).rejects.toBeDefined();
  });
});
describe('eligibility verification', () => {
  it.each(['reference', 'version', 'unrelated namespace', 'private post', 'invalid version'])(
    'validates a Social v1 %s against the requested post',
    async (form) => {
      const postId = '0035QZPT4QG00';
      const reference = buildUri(recipient, 'post', postId);
      const sourceUri =
        form === 'version'
          ? `${reference}/0035QZPT4QG02.json`
          : form === 'unrelated namespace'
            ? `pubky://${recipient}/pub/other/posts/${postId}`
            : form === 'private post'
              ? reference.replace('/pub/', '/priv/')
              : form === 'invalid version'
                ? `${reference}/0035QZPT4QG01.json`
                : reference;
      const fetcher = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            details: { author: recipient, uri: sourceUri, content: 'A contribution', kind: 'note' },
          }),
        ),
      );
      vi.stubGlobal('fetch', fetcher);
      const result = verifyRecognition(user, {
        version: 1,
        id: randomUUID(),
        createdAt: Date.now(),
        action: 'recognize',
        postId: `${recipient}:${postId}`,
        recognition: { badge: 'good-sport', reason: 'Constructive disagreement.', artifact: '' },
      });
      if (!['reference', 'version'].includes(form)) {
        await expect(result).rejects.toMatchObject({ message: 'The contribution is no longer available.' });
      } else {
        await expect(result).resolves.toEqual([
          expect.objectContaining({ recipient, postId: `${recipient}:${postId}` }),
        ]);
      }
      expect(new URL(fetcher.mock.calls[0][0]).pathname).toBe(`/v1/post/${recipient}/${postId}`);
    },
  );

  it.each([{ deleted: true, content: '' }, { content: '[DELETED]' }])(
    'rejects recognition of a deleted contribution: %j',
    async (details) => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              details: { author: recipient, uri: uri(recipient, 'p1'), ...details },
            }),
          ),
        ),
      );
      await expect(
        verifyRecognition(user, {
          version: 1,
          id: randomUUID(),
          createdAt: Date.now(),
          action: 'recognize',
          postId: `${recipient}:p1`,
          recognition: { badge: 'good-sport', reason: 'Constructive disagreement.', artifact: '' },
        }),
      ).rejects.toMatchObject({ message: 'The contribution is no longer available.' });
    },
  );
  it('rejects self awards before IO and a source with a mismatched author', async () => {
    const command: Extract<AwardCommand, { action: 'recognize' }> = {
      version: 1,
      id: randomUUID(),
      createdAt: Date.now(),
      action: 'recognize',
      postId: `${user}:p1`,
      recognition: { badge: 'good-sport', reason: 'Constructive disagreement.', artifact: '' },
    };
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    await expect(verifyRecognition(user, command)).rejects.toBeDefined();
    expect(fetcher).not.toHaveBeenCalled();
    fetcher.mockResolvedValue(new Response(JSON.stringify({ details: { author: user, content: 'hi' } })));
    await expect(verifyRecognition(user, { ...command, postId: `${recipient}:p1` })).rejects.toBeDefined();
  });
  it('recognizes an existing image contribution without requiring a text caption', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            details: { author: recipient, uri: uri(recipient, 'photo1'), content: '', kind: 'image' },
          }),
        ),
      ),
    );
    const result = await verifyRecognition(user, {
      version: 1,
      id: randomUUID(),
      createdAt: Date.now(),
      action: 'recognize',
      postId: `${recipient}:photo1`,
      recognition: { badge: 'made-it-click', reason: 'This diagram made it clear.', artifact: '' },
    });
    expect(result[0].postId).toBe(`${recipient}:photo1`);
  });
  it('counts original posts, replies and tags APPLIED, and issues all three only on qualifying evidence', async () => {
    const originals = [0, 1, 2].map((i) => ({
      details: { author: user, uri: uri(user, `p${i}`), content: 'post' },
      relationships: { replied: null, reposted: null },
      counts: { replies: i === 0 ? 5 : 0 },
      tags: [],
    }));
    const replies = [0, 1, 2, 3, 4].map((i) => ({
      details: { author: user, uri: uri(user, `r${i}`), content: 'reply' },
      relationships: { replied: uri(recipient, `root${i}`), reposted: null },
      counts: { replies: 0 },
      tags: [],
    }));
    const responders = ['c', 'd', 'e', 'f', 'g'].map((c) => `${c.repeat(52)}:reply`);
    let tagsApplied = 3;
    let rootDeleted = false;
    let sharedTopic = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const address = new URL(url);
        let result: unknown;
        if (address.pathname.endsWith('/counts')) result = { tagged: tagsApplied, tags: 100 };
        else if (address.pathname.endsWith('/by_ids')) {
          const { post_ids: ids } = JSON.parse(String(init?.body)) as { post_ids: string[] };
          result = [...originals, ...replies].filter((post) =>
            ids.some((id) => post.details.uri === uri(...(id.split(':') as [string, string]))),
          );
        } else if (address.pathname.endsWith('/keys'))
          result = {
            last_post_score: null,
            post_keys:
              address.searchParams.get('source') === 'post_replies'
                ? responders
                : address.searchParams.get('source') === 'author'
                  ? originals.map((_, i) => `${user}:p${i}`)
                  : replies.map((_, i) => `${user}:r${i}`),
          };
        else
          result = {
            details: { deleted: rootDeleted },
            relationships: { replied: null },
            tags: [{ label: sharedTopic ? 'same-topic' : address.pathname.split('/').pop() }],
          };
        return new Response(JSON.stringify(result));
      }),
    );
    const earned = await verifyAutomatic(user, ledger);
    expect(earned.receipts.map((a) => a.badge)).toEqual(['contender', 'conversation-starter', 'explorer']);
    expect(earned.receipts.every((a) => a.issuer === ledger.issuer && a.source === 'arena')).toBe(true);
    expect(earned.progress).toEqual({
      contender: { posts: 3, replies: 3, tags: 3 },
      'conversation-starter': 5,
      explorer: 5,
    });
    tagsApplied = 2;
    expect((await verifyAutomatic(user, ledger)).receipts.map((a) => a.badge)).not.toContain('contender');
    responders.splice(1); // repeated replies from one person never meet the threshold
    expect((await verifyAutomatic(user, ledger)).receipts.map((a) => a.badge)).not.toContain('conversation-starter');
    originals[0].counts.replies = 1;
    originals[1].counts.replies = 1;
    responders.push(responders[0].replace(':reply', ':another'), `${user}:self`);
    sharedTopic = true;
    const partial = await verifyAutomatic(user, ledger);
    expect(partial.progress).toEqual({
      contender: { posts: 3, replies: 3, tags: 2 },
      'conversation-starter': 1,
      explorer: 1,
    });
    // A second post, duplicate replies, self replies and repeated topics do not inflate progress.
    expect(partial.receipts).toEqual([]);
    sharedTopic = false;
    tagsApplied = 3;
    originals[0].details.content = '[DELETED]';
    expect((await verifyAutomatic(user, ledger)).receipts.map((a) => a.badge)).not.toContain('contender');
    originals[0].details.content = 'post';
    replies.slice(0, 3).forEach((reply) => Object.assign(reply.details, { deleted: true }));
    expect((await verifyAutomatic(user, ledger)).receipts.map((a) => a.badge)).not.toContain('contender');
    replies.forEach((reply) => Object.assign(reply.details, { deleted: false }));
    rootDeleted = true;
    const deleted = await verifyAutomatic(user, ledger);
    expect(deleted.receipts.map((a) => a.badge)).not.toContain('explorer');
    expect(deleted.progress.explorer).toBe(0);
  });
});
