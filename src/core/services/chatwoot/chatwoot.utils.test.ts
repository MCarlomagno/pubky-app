import { describe, expect, it } from 'vitest';
import { asInvalid } from '@/test-utils/type-assertions';
import type { TChatwootContact } from './chatwoot.types';
import { buildAnonymousChatwootIdentity, extractSourceId } from './chatwoot.utils';

const testData = {
  pubky: 'o1gg96ewuojmopcjbz8895478wdtxtzzuxnfjjz8o8e77csa1ngo',
  contactId: 456,
  sourceId: 'source-123',
};

const createMockContact = (overrides: Partial<TChatwootContact> = {}): TChatwootContact => ({
  id: testData.contactId,
  email: 'contact@example.com',
  name: 'Test User',
  contact_inboxes: [
    {
      source_id: testData.sourceId,
    },
  ],
  ...overrides,
});

describe('chatwoot.utils', () => {
  it('creates a distinct anonymous identity for every unauthenticated submission', () => {
    const first = buildAnonymousChatwootIdentity();
    const second = buildAnonymousChatwootIdentity();
    expect(first.email).toMatch(/^anonymous-[a-f0-9-]+@arena\.invalid$/);
    expect(second.email).not.toBe(first.email);
    expect(first.name).toBe('Anonymous Arena submission');
  });

  describe('extractSourceId', () => {
    it('should extract source ID from contact with inbox associations', () => {
      const contact = createMockContact();
      const email = 'contact@example.com';

      const sourceId = extractSourceId(contact, email);

      expect(sourceId).toBe(testData.sourceId);
    });

    it('should return first inbox source ID when multiple inboxes exist', () => {
      const firstSourceId = 'first-source';
      const contact = createMockContact({
        contact_inboxes: [{ source_id: firstSourceId }, { source_id: 'second-source' }],
      });
      const email = 'contact@example.com';

      const sourceId = extractSourceId(contact, email);

      expect(sourceId).toBe(firstSourceId);
    });

    it('should throw AppError when contact has empty inbox associations', () => {
      const contact = createMockContact({ contact_inboxes: [] });
      const email = 'contact@example.com';

      expect(() => extractSourceId(contact, email)).toThrow('Contact has no inbox associations');
    });

    it('should throw AppError when contact has undefined inbox associations', () => {
      const contact = asInvalid<TChatwootContact>({
        id: testData.contactId,
        email: 'contact@example.com',
        name: 'Test User',
        contact_inboxes: undefined,
      });
      const email = 'contact@example.com';

      expect(() => extractSourceId(contact, email)).toThrow('Contact has no inbox associations');
    });

    it('should include contactId and email in error context', () => {
      const contact = createMockContact({ contact_inboxes: [] });
      const email = 'contact@example.com';

      try {
        extractSourceId(contact, email);
        expect.fail('Should have thrown an error');
      } catch (error) {
        expect(error).toHaveProperty('context');
        expect((error as { context: { contactId: number; email: string } }).context).toEqual({
          contactId: testData.contactId,
          email,
        });
      }
    });
  });
});
