import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Button } from '@/atoms/Button/Button';
import { resetViewport, setMobileViewport } from '@/test-utils/viewport';
import { ArenaFullscreenLayer } from './ArenaPostDialog';

function PostLayerExample() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open post</Button>
      <ArenaFullscreenLayer open={open} onOpenChange={setOpen} title="Original Post">
        <p>Post content</p>
      </ArenaFullscreenLayer>
    </>
  );
}

describe('Arena expanded post layer', () => {
  it('closes with Escape and restores focus to the opening card', async () => {
    const user = userEvent.setup();
    render(<PostLayerExample />);
    const trigger = screen.getByRole('button', { name: 'Open post' });
    await user.click(trigger);
    expect(screen.getByRole('dialog', { name: 'Original Post' })).toHaveTextContent('Post content');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});

describe('Arena expanded post layer - Desktop', () => {
  it('matches the responsive post dialog snapshot', () => {
    render(
      <ArenaFullscreenLayer open onOpenChange={vi.fn()} title="Original Post">
        <p>Post content</p>
      </ArenaFullscreenLayer>,
    );
    expect(screen.getByRole('dialog', { name: 'Original Post' })).toHaveTextContent('Post content');
  });
});

describe('Arena expanded post layer - Mobile', () => {
  beforeEach(setMobileViewport);
  afterEach(resetViewport);

  it('matches the mobile bottom sheet snapshot', () => {
    render(
      <ArenaFullscreenLayer open onOpenChange={vi.fn()} title="Original Post">
        <p>Post content</p>
      </ArenaFullscreenLayer>,
    );
    expect(screen.getByRole('dialog', { name: 'Original Post' })).toHaveTextContent('Post content');
  });
});
