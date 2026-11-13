import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RankedArenaIdea } from '@/libs/arena/arena';
import { ArenaGraphImagePreview } from './ArenaGraphImagePreview';

const mocks = vi.hoisted(() => ({ details: vi.fn(), images: vi.fn() }));
vi.mock('@/hooks/usePostDetails/usePostDetails', () => ({ usePostDetails: mocks.details }));
vi.mock('./useArenaPostImages', () => ({ useArenaPostImages: mocks.images }));

const idea: RankedArenaIdea = {
  id: 'author:image',
  author: 'author',
  preview: 'A mountain trail',
  attachments: ['pubky://author/pub/pubky.app/files/image'],
  kind: 'image',
  indexedAt: 1,
  tags: 1,
  replies: 0,
  reposts: 0,
  replyTo: null,
  rank: 1,
  score: 1,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.details.mockReturnValue({ postDetails: { is_blurred: false }, isLoading: false });
  mocks.images.mockReturnValue(new Map([[idea.id, { src: '/trail.jpg', alt: 'Mountain trail' }]]));
});

describe('ArenaGraphImagePreview', () => {
  it('loads the image from the existing attachment preview path', () => {
    const { container } = render(<ArenaGraphImagePreview idea={idea} />);
    expect(mocks.details).toHaveBeenCalledWith(idea.id);
    expect(mocks.images).toHaveBeenCalledWith([idea]);
    expect(container.querySelector('img')).toHaveAttribute('src', '/trail.jpg');
  });

  it('hides a cached thumbnail when the post becomes blurred', () => {
    const { container, rerender } = render(<ArenaGraphImagePreview idea={idea} />);
    mocks.details.mockReturnValue({ postDetails: { is_blurred: true }, isLoading: false });
    rerender(<ArenaGraphImagePreview idea={idea} />);
    expect(mocks.images).toHaveBeenLastCalledWith([]);
    expect(container.querySelector('img')).not.toBeInTheDocument();
    expect(screen.getByText('Content warning')).toBeInTheDocument();
  });

  it('withholds cached images until post details are available', () => {
    mocks.details.mockReturnValue({ postDetails: undefined, isLoading: true });
    const { container } = render(<ArenaGraphImagePreview idea={idea} />);
    expect(mocks.images).toHaveBeenCalledWith([]);
    expect(container.querySelector('img')).not.toBeInTheDocument();
  });
});
