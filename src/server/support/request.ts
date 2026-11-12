import { NextResponse } from 'next/server';
import { SUPPORT_RATE_WINDOW_MS, SUPPORT_REQUEST_MAX_BYTES } from '@/config/support';
import { readResponseBody } from '@/services/nextjs/nextjs.utils';
import { allowSupportRequest } from './rate-limit';

function failure(error: string, status: number, retryAfter?: number) {
  return {
    ok: false as const,
    response: NextResponse.json(
      { error },
      {
        status,
        headers: { 'Cache-Control': 'no-store', ...(retryAfter ? { 'Retry-After': String(retryAfter) } : {}) },
      },
    ),
  };
}

export async function readSupportRequest(request: Request) {
  const origin = request.headers.get('origin');
  if ((origin && origin !== new URL(request.url).origin) || request.headers.get('sec-fetch-site') === 'cross-site') {
    return failure('Cross-site submissions are not allowed.', 403);
  }
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return failure('Send a JSON request.', 415);
  }
  if (Number(request.headers.get('content-length')) > SUPPORT_REQUEST_MAX_BYTES) {
    return failure('Request too large.', 413);
  }
  try {
    if (!(await allowSupportRequest(request))) {
      return failure(
        'Too many support submissions. Please try again later.',
        429,
        Math.ceil(SUPPORT_RATE_WINDOW_MS / 1000),
      );
    }
  } catch {
    // Never bypass limits on a database outage or leak database errors to the caller/telemetry.
    return failure('Support submissions are temporarily unavailable.', 503);
  }
  const result = await readResponseBody(request, { maxBytes: SUPPORT_REQUEST_MAX_BYTES, timeoutMs: 10000 });
  if (!result.ok) {
    return failure('Could not read the request.', result.reason === 'body_too_large' ? 413 : 408);
  }
  try {
    const body = JSON.parse(result.body);
    if (!body || typeof body !== 'object' || Array.isArray(body)) return failure('Invalid request.', 400);
    return { ok: true as const, body };
  } catch {
    return failure('Invalid JSON.', 400);
  }
}
