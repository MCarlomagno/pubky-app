import { getValidMimeTypes } from 'pubky-app-specs';
import { describe, expect, it } from 'vitest';
import {
  ARTICLE_SUPPORTED_ATTACHMENT_MIME_TYPES,
  POST_SUPPORTED_ATTACHMENT_MIME_TYPES,
} from '@/config/attachmentMimeTypes';

describe('legacy attachment MIME policy', () => {
  it('accepts exactly the MIME types the 0.x package accepted, in the same order', () => {
    expect(POST_SUPPORTED_ATTACHMENT_MIME_TYPES).toEqual(getValidMimeTypes());
    expect(POST_SUPPORTED_ATTACHMENT_MIME_TYPES).toEqual([
      'application/javascript',
      'application/json',
      'application/octet-stream',
      'application/pdf',
      'application/x-www-form-urlencoded',
      'application/xml',
      'application/zip',
      'audio/mpeg',
      'audio/wav',
      'image/gif',
      'image/jpeg',
      'image/png',
      'image/svg+xml',
      'image/webp',
      'multipart/form-data',
      'text/css',
      'text/html',
      'text/plain',
      'text/xml',
      'video/mp4',
      'video/mpeg',
    ]);
    expect(POST_SUPPORTED_ATTACHMENT_MIME_TYPES).not.toContain('text/csv');
  });

  it('keeps the article cover image-only', () => {
    expect(ARTICLE_SUPPORTED_ATTACHMENT_MIME_TYPES).toEqual([
      'image/gif',
      'image/jpeg',
      'image/png',
      'image/svg+xml',
      'image/webp',
    ]);
  });
});
