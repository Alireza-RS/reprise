// Two buttons side by side for two fingers, one of each hand. On a computer
// the keys F and J do the same, where the index fingers lie, and on a piano
// keyboard everything below and above its middle C.

import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { listenToKeys, momentOf } from '../../app/host';
import type { Side } from '../../engine/hands/meet';
import { taps } from '../../input/hub';

/** The key that stands for each hand where only the rhythm is asked for: the middle lines of the two staves. */
export const KEY_OF: Record<Side, number> = { right: 71, left: 50 };
/** The hand that a key belongs to, seen from middle C. */
export const sideOfKey = (midi: number): Side => (midi < 60 ? 'left' : 'right');

const LETTERS: Record<string, Side> = { f: 'left', j: 'right' };

export function TwoPads(props: { disabled: boolean }) {
  const [down, setDown] = useState<Record<Side, boolean>>({ left: false, right: false });
  const timers = useRef<Record<Side, number>>({ left: 0, right: 0 });
  const tap = (side: Side, t: number, source: 'pad' | 'keys') => {
    taps.emit({ t, source, midi: KEY_OF[side] });
    const show = (isDown: boolean) => setDown((now) => ({ ...now, [side]: isDown }));
    show(true);
    window.clearTimeout(timers.current[side]);
    timers.current[side] = window.setTimeout(() => show(false), 110);
  };
  useLayoutEffect(() => {
    if (props.disabled) return;
    return listenToKeys((event) => {
      const side = LETTERS[event.key.toLowerCase()];
      if (!side || event.repeat) return;
      event.preventDefault();
      tap(side, momentOf(event), 'keys');
    });
  }, [props.disabled]);
  useLayoutEffect(
    () => () => {
      window.clearTimeout(timers.current.left);
      window.clearTimeout(timers.current.right);
    },
    [],
  );
  return (
    <div class="two-pads">
      {(['left', 'right'] as const).map((side) => (
        <button
          type="button"
          class={`tap-pad is-${side}${down[side] ? ' down' : ''}`}
          disabled={props.disabled}
          onPointerDown={(event) => {
            event.preventDefault();
            tap(side, momentOf(event), 'pad');
          }}
          data-testid={`pad-${side}`}
        >
          <span>{side === 'left' ? 'Left' : 'Right'}</span>
          <kbd>{side === 'left' ? 'F' : 'J'}</kbd>
        </button>
      ))}
    </div>
  );
}
