// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SUPPORT_RATE_PER_IP } from '@/config/support';

vi.mock('@/server/database', () => ({ getArenaDatabasePool: () => undefined }));

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('VERCEL', '');
});
afterEach(() => vi.unstubAllEnvs());

it('does not grant new quotas for spoofed forwarding headers outside a trusted ingress', async () => {
  const { allowSupportRequest } = await import('./rate-limit');
  for (let i = 0; i <= SUPPORT_RATE_PER_IP; i++) {
    const request = new Request('https://arena.test/api/feedback', {
      headers: { 'X-Forwarded-For': `203.0.113.${i}` },
    });
    expect(await allowSupportRequest(request)).toBe(i < SUPPORT_RATE_PER_IP);
  }
});

it.each(['production', 'vercel'])('refuses %s submissions without shared storage', async (deployment) => {
  if (deployment === 'production') vi.stubEnv('NODE_ENV', 'production');
  else vi.stubEnv('VERCEL', '1');
  const { allowSupportRequest } = await import('./rate-limit');
  await expect(allowSupportRequest(new Request('https://arena.test/api/feedback'))).rejects.toMatchObject({
    context: { statusCode: 503 },
  });
});
