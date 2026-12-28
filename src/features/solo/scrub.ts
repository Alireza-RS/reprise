// A drawing of a voice is something to put a finger on. Pressed, the voice is
// heard from that place on. Drawn along, the mark follows the finger without a
// sound, and the voice is heard from where the finger is lifted.

import type { TargetedMouseEvent, TargetedPointerEvent } from 'preact';
import { useRef } from 'preact/hooks';

/** A finger that has moved less than this has pressed, and has not been drawn along, in pixels. */
const STILL = 6;

type Handler = (event: TargetedPointerEvent<Element>) => void;

/**
 * What an element needs for that. `put` is told which share of its width the finger is at, or of that of the
 * part of it with a certain class, and whether the finger is still on it. `press` is for a press that has no
 * place: one by a key, or beside that part.
 */
export function useScrub(
  put: (share: number, isHeld: boolean) => void,
  press: () => void = () => undefined,
  part?: string,
): {
  onPointerDown: Handler;
  onPointerMove: Handler;
  onPointerUp: Handler;
  onPointerCancel: Handler;
  onClick: (event: TargetedMouseEvent<Element>) => void;
} {
  const finger = useRef({ from: null as number | null, isDrawn: false }).current;
  const placeOf = (event: MouseEvent) => {
    const all = event.currentTarget as Element;
    const { left, width } = ((part && all.querySelector(part)) || all).getBoundingClientRect();
    return (event.clientX - left) / Math.max(1, width);
  };
  const shareAt = (event: MouseEvent) => Math.min(1, Math.max(0, placeOf(event)));
  const isOn = (event: MouseEvent) => shareAt(event) === placeOf(event);
  return {
    onPointerDown(event) {
      if (event.button === 0 && isOn(event))
        Object.assign(finger, { from: event.clientX, isDrawn: false });
    },
    onPointerMove(event) {
      if (finger.from === null) return;
      if (!finger.isDrawn) {
        if (Math.abs(event.clientX - finger.from) < STILL) return;
        finger.isDrawn = true;
        event.currentTarget.setPointerCapture(event.pointerId);
      }
      put(shareAt(event), true);
    },
    onPointerUp(event) {
      if (finger.from !== null && finger.isDrawn) put(shareAt(event), false);
      finger.from = null;
    },
    // (The page scrolls instead.)
    onPointerCancel() {
      Object.assign(finger, { from: null, isDrawn: false });
    },
    onClick(event) {
      // (After a finger was drawn along, the browser calls that a press as well.)
      if (finger.isDrawn) finger.isDrawn = false;
      else if (event.detail === 0 || !isOn(event)) press();
      else put(shareAt(event), false);
    },
  };
}
