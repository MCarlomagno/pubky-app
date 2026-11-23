import { getImageProps } from 'next/image';
import { badges } from '@/libs/awards/awards';
import { AWARD_ART_SIZES } from './AwardArt';

/** Warm the same responsive image URLs used by the gallery and detail views. */
export function AwardArtPreloads() {
  return badges.flatMap((badge) =>
    Object.values(AWARD_ART_SIZES).map((size) => {
      const { props } = getImageProps({
        src: `/images/awards/${badge.id}.png`,
        alt: badge.name,
        width: size,
        height: size,
      });
      return (
        <link
          key={`${badge.id}-${size}`}
          rel="preload"
          as="image"
          href={props.src}
          imageSrcSet={props.srcSet}
          imageSizes={props.sizes}
          fetchPriority="low"
        />
      );
    }),
  );
}
