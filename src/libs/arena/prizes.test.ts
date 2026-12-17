import { describe, expect, it } from 'vitest';
import { canonicalizeTagLabel, isValidTagLabel } from '@/libs/utils/utils';
import { parseCompositeId } from '@/models/models.utils';
import { monthlyPrize, pastWinners, previewWeights, type PrizeChallenge, prizePhase, sampleWinners } from './prizes';

const round: PrizeChallenge = {
  startsAt: '2027-01-01T00:00:00Z',
  endsAt: '2027-01-31T18:00:00Z',
  tag: 'bitcoin',
  amount: 50000,
  brief: {
    title: 'Topic',
    description: 'Description',
    sponsor: 'Example',
    eligibility: 'Free',
    judging: 'Clarity',
    rulesUrl: 'https://example.org/rules',
  },
};

describe('Monthly prize', () => {
  it('keeps the published round and archive usable by the composer and post links', () => {
    for (const entry of [monthlyPrize, ...pastWinners, ...sampleWinners]) {
      if (!entry) continue;
      const { tag, amount } = entry;
      expect(canonicalizeTagLabel(tag)).toBe(tag);
      expect(isValidTagLabel(tag)).toBe(true);
      expect(Number.isSafeInteger(amount) && amount > 0).toBe(true);
    }
    if (monthlyPrize) {
      expect(Date.parse(monthlyPrize.startsAt)).toBeLessThan(Date.parse(monthlyPrize.endsAt));
      if (monthlyPrize.brief) {
        for (const field of Object.values(monthlyPrize.brief)) {
          if (typeof field === 'string') expect(field.trim()).not.toBe('');
        }
      }
    }
    for (const criteria of [previewWeights, monthlyPrize?.brief?.judging]) {
      if (!criteria || typeof criteria === 'string') continue;
      const weights = Object.values(criteria);
      expect(weights.every((weight) => weight > 0)).toBe(true);
      expect(weights.reduce((sum, weight) => sum + weight, 0)).toBe(100);
    }
    for (const archive of [pastWinners, sampleWinners]) {
      const months = archive.map(({ month }) => month);
      expect(months).toEqual([...new Set(months)].sort().reverse());
      for (const { month, winner } of archive) {
        expect(month).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/);
        expect(() => parseCompositeId(winner.postId)).not.toThrow();
      }
    }
  });

  it.each([
    ['2026-12-31T23:59:59Z', 'upcoming'],
    ['2027-01-01T00:00:00Z', 'live'],
    ['2027-01-29T18:00:00Z', 'finalDays'],
    ['2027-01-31T17:59:59Z', 'finalDays'],
    ['2027-01-31T18:00:00Z', 'judging'],
  ])('shows the correct phase at %s', (instant, expected) => {
    expect(prizePhase(round, Date.parse(instant))).toBe(expected);
  });

  it('never promotes an unapproved brief to a live prize', () => {
    expect(prizePhase({ ...round, brief: null }, Date.parse(round.startsAt))).toBe('preview');
  });
});
