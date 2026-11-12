import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FullUserListItemSkeleton } from './FullUserListItemSkeleton';

describe('FullUserListItemSkeleton', () => {
  it('renders full skeleton', () => {
    render(<FullUserListItemSkeleton />);
    expect(screen.getByTestId('user-list-item-skeleton-full')).toBeInTheDocument();
  });
  it('supports the tag-free people row with a round follow placeholder', () => {
    const { container } = render(<FullUserListItemSkeleton showTags={false} />);
    expect(screen.getByTestId('user-list-item-skeleton-full')).toHaveClass('p-0', 'bg-transparent');
    expect(container.querySelectorAll('[data-slot="skeleton"].rounded-full')).toHaveLength(2);
    expect(container.querySelector('.lg\\:hidden')).not.toBeInTheDocument();
  });
});
