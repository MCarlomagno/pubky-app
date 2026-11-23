import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { badges } from '@/libs/awards/awards';
import { AWARD_ART_SIZES, AwardArt } from './AwardArt';
import { AwardArtPreloads } from './AwardArtPreloads';

describe('AwardArtPreloads', () => {
  it('preloads every award at the exact responsive URLs used by gallery and detail images', () => {
    const { rerender } = render(<AwardArtPreloads />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    const links = [...document.querySelectorAll<HTMLLinkElement>('link[rel="preload"][as="image"]')].filter((link) =>
      link.href.includes('awards'),
    );
    expect(links).toHaveLength(badges.length * Object.keys(AWARD_ART_SIZES).length);
    for (const link of links) {
      expect(link).toHaveAttribute('fetchpriority', 'low');
      expect(link.getAttribute('imagesrcset')).toContain('/_next/image?');
    }

    rerender(
      <>
        <AwardArtPreloads />
        {badges.flatMap((badge) =>
          Object.values(AWARD_ART_SIZES).map((size) => (
            <AwardArt key={`${badge.id}-${size}`} badge={badge.id} size={size} />
          )),
        )}
      </>,
    );
    for (const image of screen.getAllByRole('img')) {
      const link = links.find((link) => link.getAttribute('imagesrcset') === image.getAttribute('srcset'));
      expect(link).toBeDefined();
      expect(link).toHaveAttribute('href', image.getAttribute('src'));
    }
    expect(document.querySelectorAll('link[rel="preload"][as="image"]')).toHaveLength(links.length);
  });
});
