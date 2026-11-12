import type { FocusEvent, PointerEvent } from 'react';

/** Pick a new angle on entry, leaving it stable until the hover/focus ends. */
export function getHoverTiltProps({ enabled = true, maxDegrees = 3, minAngleChange = 0 } = {}) {
  const rotate = (element: HTMLElement) => {
    const previous = Number.parseFloat(element.style.getPropertyValue('--hover-rotation'));
    const direction = Math.random() < 0.5 ? -1 : 1;
    const candidate = direction * (2 + Math.random() * (maxDegrees - 2));
    const degrees = Math.abs(candidate - previous) < minAngleChange ? -candidate : candidate;
    element.style.setProperty('--hover-rotation', `${degrees}deg`);
  };

  return {
    onPointerEnter: (event: PointerEvent<HTMLElement>) => {
      if (enabled && event.pointerType !== 'touch') rotate(event.currentTarget);
    },
    onFocus: (event: FocusEvent<HTMLElement>) => {
      if (
        enabled &&
        !event.currentTarget.matches(':hover') &&
        !event.currentTarget.contains(event.relatedTarget) &&
        event.target.matches(':focus-visible')
      ) {
        rotate(event.currentTarget);
      }
    },
  };
}
