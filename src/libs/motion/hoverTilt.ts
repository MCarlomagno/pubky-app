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
  const activate = (element: HTMLElement, attribute: 'data-hover-tilt' | 'data-focus-tilt') => {
    if (!element.hasAttribute('data-hover-tilt') && !element.hasAttribute('data-focus-tilt')) rotate(element);
    // Set the angle before enabling the transition, so CSS cannot animate to a stale angle first.
    element.setAttribute(attribute, '');
  };

  return {
    onPointerEnter: (event: PointerEvent<HTMLElement>) => {
      if (enabled && event.pointerType !== 'touch') activate(event.currentTarget, 'data-hover-tilt');
    },
    onPointerLeave: (event: PointerEvent<HTMLElement>) => {
      event.currentTarget.removeAttribute('data-hover-tilt');
    },
    onPointerCancel: (event: PointerEvent<HTMLElement>) => {
      event.currentTarget.removeAttribute('data-hover-tilt');
    },
    onFocus: (event: FocusEvent<HTMLElement>) => {
      if (enabled && event.target.matches(':focus-visible')) activate(event.currentTarget, 'data-focus-tilt');
    },
    onBlur: (event: FocusEvent<HTMLElement>) => {
      if (!event.currentTarget.contains(event.relatedTarget)) {
        event.currentTarget.removeAttribute('data-focus-tilt');
      }
    },
  };
}
