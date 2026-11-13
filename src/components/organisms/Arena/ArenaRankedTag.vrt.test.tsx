import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import styles from './Arena.module.css';
import { ArenaRankedTag } from './ArenaRankedTag';

beforeEach(async () => {
  // This regression depends on real transitions and browser hit testing.
  document.querySelector<HTMLStyleElement>('#__vrt_stabilizer__')!.sheet!.disabled = true;
  await page.elementLocator(document.documentElement).hover({ position: { x: 5, y: 5 }, force: true });
});

afterEach(() => {
  document.querySelector<HTMLStyleElement>('#__vrt_stabilizer__')!.sheet!.disabled = false;
  vi.restoreAllMocks();
});

it.each([
  { rank: 1, edge: 'lower', random: 0.25, angle: '-2.5deg', nextAngle: '2.5deg' },
  { rank: 2, edge: 'upper', random: 0.75, angle: '3.5deg', nextAngle: '-3.5deg' },
])('keeps its angle while hovering the $edge edge', async ({ rank, edge, random, angle, nextAngle }) => {
  const onClick = vi.fn();
  const screen = await render(
    <div className="p-20">
      <ArenaRankedTag label="planb-lugano" count={190} rank={rank} onClick={onClick} />
    </div>,
  );
  const control = screen.container.querySelector<HTMLElement>(`.${styles.rankedTopicControl}`)!;
  const group = control.querySelector<HTMLElement>(`.${styles.topicTagGroup}`)!;
  const bounds = control.getBoundingClientRect();
  const restingAngle = getComputedStyle(group).rotate;
  const entries = vi.fn();
  control.addEventListener('pointerenter', entries);
  vi.spyOn(Math, 'random').mockReturnValue(random);

  await page.elementLocator(control).hover({
    position: { x: bounds.width - 8, y: edge === 'lower' ? bounds.height + 3 : -3 },
    force: true,
  });
  // Stay still beyond two transition durations to catch repeated leave/enter cycles.
  await new Promise((resolve) => setTimeout(resolve, 700));
  expect(entries).toHaveBeenCalledTimes(1);
  expect(getComputedStyle(group).rotate).toBe(angle);

  await screen.getByRole('button').hover();
  expect(entries).toHaveBeenCalledTimes(1);
  expect(getComputedStyle(group).rotate).toBe(angle);
  await screen.getByRole('button').click();
  expect(onClick).toHaveBeenCalledTimes(1);
  expect(getComputedStyle(group).rotate).toBe(angle);

  await page.elementLocator(screen.container).hover({ position: { x: 5, y: 5 }, force: true });
  await expect.poll(() => getComputedStyle(group).rotate).toBe(restingAngle);
  await screen.getByRole('button').hover();
  await expect.poll(() => getComputedStyle(group).rotate).toBe(nextAngle);
  expect(entries).toHaveBeenCalledTimes(2);
});

it('waits for the new angle before starting a repeated hover animation', async () => {
  const screen = await render(
    <div className="p-20">
      <ArenaRankedTag label="planb-lugano" count={190} rank={1} onClick={() => {}} />
    </div>,
  );
  const control = screen.container.querySelector<HTMLElement>(`.${styles.rankedTopicControl}`)!;
  const group = control.querySelector<HTMLElement>(`.${styles.topicTagGroup}`)!;
  const restingAngle = getComputedStyle(group).rotate;
  const random = vi.spyOn(Math, 'random').mockReturnValue(0.25);
  await screen.getByRole('button').hover();
  await expect.poll(() => getComputedStyle(group).rotate).toBe('-2.5deg');
  await page.elementLocator(screen.container).hover({ position: { x: 5, y: 5 }, force: true });
  await expect.poll(() => getComputedStyle(group).rotate).toBe(restingAngle);

  random.mockReturnValue(0.75);
  // Native :hover can change before React processes pointerover on a busy page.
  // Hold that event so the browser has time to reveal any premature transition.
  const deferPointerEvent = (event: PointerEvent) => event.stopImmediatePropagation();
  document.addEventListener('pointerover', deferPointerEvent, true);
  document.addEventListener('pointerout', deferPointerEvent, true);
  try {
    await screen.getByRole('button').hover();
    await new Promise((resolve) => setTimeout(resolve, 350));
    expect(control.matches(':hover')).toBe(true);
    expect(control.style.getPropertyValue('--hover-rotation')).toBe('-2.5deg');
    expect(getComputedStyle(group).rotate).toBe(restingAngle);
  } finally {
    document.removeEventListener('pointerover', deferPointerEvent, true);
    document.removeEventListener('pointerout', deferPointerEvent, true);
  }

  control.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
  await expect.poll(() => getComputedStyle(group).rotate).toBe('3.5deg');
});

it('keeps the keyboard focus angle when the pointer enters and leaves', async () => {
  const screen = await render(
    <div className="p-20">
      <ArenaRankedTag label="planb-lugano" count={190} rank={1} onClick={() => {}} />
      <button>Next control</button>
    </div>,
  );
  const group = screen.container.querySelector<HTMLElement>(`.${styles.topicTagGroup}`)!;
  const restingAngle = getComputedStyle(group).rotate;
  const random = vi.spyOn(Math, 'random').mockReturnValue(0.25);
  await userEvent.tab();
  // Safari's platform setting can skip buttons in the Tab order; retain keyboard modality.
  screen.getByRole('button', { name: 'planb-lugano tag (190 posts)' }).element().focus();
  await expect.poll(() => getComputedStyle(group).rotate).toBe('-2.5deg');
  random.mockReturnValue(0.75);
  await screen.getByRole('button', { name: 'planb-lugano tag (190 posts)' }).hover();
  await new Promise((resolve) => setTimeout(resolve, 350));
  expect(getComputedStyle(group).rotate).toBe('-2.5deg');
  await page.elementLocator(screen.container).hover({ position: { x: 5, y: 5 }, force: true });
  expect(getComputedStyle(group).rotate).toBe('-2.5deg');
  await userEvent.tab();
  screen.getByRole('button', { name: 'Next control' }).element().focus();
  await expect.poll(() => getComputedStyle(group).rotate).toBe(restingAngle);
});

it('picks just one angle per entry when moving between tags repeatedly', async () => {
  const labels = ['planb-lugano', 'bitkit-game', 'ai'];
  const screen = await render(
    <div className="space-y-3 p-20">
      {labels.map((label, index) => (
        <div key={label}>
          <ArenaRankedTag label={label} count={190 - index} rank={index + 1} onClick={() => {}} />
        </div>
      ))}
    </div>,
  );
  vi.spyOn(Math, 'random').mockReturnValue(0.25);
  for (const angle of ['-2.5deg', '2.5deg']) {
    for (const [index, label] of labels.entries()) {
      const button = screen.getByRole('button', { name: `${label} tag (${190 - index} posts)` });
      const group = button.element().closest<HTMLElement>(`.${styles.topicTagGroup}`)!;
      await button.hover();
      await expect.poll(() => getComputedStyle(group).rotate).toBe(angle);
      await new Promise((resolve) => setTimeout(resolve, 350));
      expect(getComputedStyle(group).rotate).toBe(angle);
      expect(screen.container.querySelectorAll('[data-hover-tilt]')).toHaveLength(1);
    }
  }
});
