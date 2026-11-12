import { breadcrumbsIntegration, BrowserClient, defaultStackParser } from '@sentry/browser';
import { getCurrentScope, setCurrentClient } from '@sentry/core';
import { expect, it } from 'vitest';
import { getSentryInitBase } from './sentry';

it('keeps recovery-word clicks out of a real SDK error envelope while retaining ordinary clicks', async () => {
  const envelopes: unknown[] = [];
  const scope = getCurrentScope();
  const previousClient = scope.getClient();
  const client = new BrowserClient({
    ...getSentryInitBase(),
    dsn: 'https://public@example.com/1',
    stackParser: defaultStackParser,
    integrations: [breadcrumbsIntegration({ dom: true, fetch: false, xhr: false })],
    transport: () => ({
      send: async (envelope) => {
        envelopes.push(envelope);
        return { statusCode: 200 };
      },
      flush: async () => true,
    }),
  });
  const ordinary = document.createElement('button');
  ordinary.id = 'public-control';
  const sensitive = document.createElement('div');
  sensitive.className = 'sentry-block sentry-ignore';
  const secret = document.createElement('button');
  secret.id = 'backup-recovery-phrase-word-zebra-1';
  sensitive.append(secret);
  document.body.append(ordinary, sensitive);
  try {
    setCurrentClient(client);
    scope.clearBreadcrumbs();
    client.init();
    ordinary.click();
    secret.click();
    scope.captureException(new Error('Synthetic privacy regression'));
    await client.flush(1000);
    const captured = JSON.stringify(envelopes);
    expect(captured).toContain('public-control');
    expect(captured).not.toContain('zebra');
    expect(captured).not.toContain('backup-recovery-phrase');
  } finally {
    ordinary.remove();
    sensitive.remove();
    await client.close();
    scope.clearBreadcrumbs();
    scope.setClient(previousClient);
  }
});
