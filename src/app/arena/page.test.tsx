import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ArenaPage from './page';

vi.mock('@/organisms/Awards/AwardArtPreloads', () => ({ AwardArtPreloads: () => <span>Preload award art</span> }));
vi.mock('@/templates/Feed/Hot/Hot', () => ({ Hot: () => <main>Arena tabs</main> }));

describe('Arena page', () => {
  it('starts award preloading alongside the Arena tabs, before Awards is opened', () => {
    render(<ArenaPage />);
    expect(screen.getByRole('main')).toHaveTextContent('Arena tabs');
    expect(screen.getByText('Preload award art')).toBeInTheDocument();
  });
});
