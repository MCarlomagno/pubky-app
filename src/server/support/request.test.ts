// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SUPPORT_REQUEST_MAX_BYTES } from '@/config/support';
import { allowSupportRequest } from './rate-limit';
import { readSupportRequest } from './request';

vi.mock('./rate-limit', () => ({ allowSupportRequest: vi.fn() }));
beforeEach(() => {
  vi.mocked(allowSupportRequest).mockReset().mockResolvedValue(true);
});
afterEach(() => {
  vi.useRealTimers();
});
const request = (body = '{}', headers: Record<string, string> = {}) =>
  new Request('https://arena.test/api/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body,
  });
async function status(input: Request) {
  const result = await readSupportRequest(input);
  return result.ok ? 200 : result.response.status;
}

it('refuses cross-site requests and non-JSON submissions before storage or submission', async () => {
  expect(await status(request('{}', { Origin: 'https://evil.test' }))).toBe(403);
  expect(await status(request('{}', { 'Content-Type': 'text/plain' }))).toBe(415);
  expect(allowSupportRequest).not.toHaveBeenCalled();
});
it('enforces limits without trusting Content-Length, and rejects malformed JSON', async () => {
  expect(await status(request('x'.repeat(SUPPORT_REQUEST_MAX_BYTES + 1), { 'Content-Length': '1' }))).toBe(413);
  expect(await status(request('broken'))).toBe(400);
  expect(await status(request('[]'))).toBe(400);
});
it('fails closed when quota is exhausted or shared storage fails', async () => {
  vi.mocked(allowSupportRequest).mockResolvedValue(false);
  const result = await readSupportRequest(request());
  expect(result.ok).toBe(false);
  if (!result.ok) {
    expect(result.response.status).toBe(429);
    expect(result.response.headers.get('Retry-After')).toBe('900');
  }
  vi.mocked(allowSupportRequest).mockRejectedValue(new Error('private database detail'));
  expect(await status(request())).toBe(503);
});
it('cancels stalled request bodies at the deadline', async () => {
  vi.useFakeTimers();
  const cancel = vi.fn();
  const init = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: new ReadableStream({ cancel }),
    duplex: 'half',
  };
  const response = status(new Request('https://arena.test/api/feedback', init));
  await vi.advanceTimersByTimeAsync(10000);
  expect(await response).toBe(408);
  expect(cancel).toHaveBeenCalledOnce();
});
