// Two pads to tap on: one for the beat, one for the syllables. Quick syllables
// need two fingers that take turns, so they have two keys of the computer's
// keyboard, and a pad wide enough for two thumbs.

import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { listenToKeys, momentOf } from '../../app/host';
import { notes } from '../../input/hub';

export type Pad = 'beat' | 'syllable';

export interface PadTap {
  pad: Pad;
  /** On the page's clock, in milliseconds. */
  t: number;
  source: 'pad' | 'keys' | 'midi';
}

const KEYS: Readonly<Record<string, Pad>> = {
  f: 'beat',
  j: 'syllable',
  k: 'syllable',
  ' ': 'syllable',
};
/** On a piano keyboard the keys below middle C tap the beat. */
const MIDDLE_C = 60;

/** How long a pad stays lit after a tap, in ms. */
const LIT = 90;

export function Pads(props: {
  /** Which of the two there are. With one of them every key belongs to it. */
  has: readonly Pad[];
  /** Pads that do nothing yet. */
  waits?: readonly Pad[];
  onTap: (tap: PadTap) => void;
}) {
  const { has, waits = [] } = props;
  const [lit, setLit] = useState<Pad | null>(null);
  const timer = useRef(0);
  const latest = useRef(props);
  latest.current = props;

  const tap = (wanted: Pad, t: number, source: PadTap['source']) => {
    const { has: pads, waits: idle = [], onTap } = latest.current;
    const pad = pads.includes(wanted) ? wanted : pads[0]!;
    if (idle.includes(pad)) return;
    onTap({ pad, t, source });
    setLit(pad);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setLit(null), LIT);
  };
  // Attached before the first paint, so that no tap is lost.
  useLayoutEffect(() => {
    const offKeys = listenToKeys((event) => {
      const pad = KEYS[event.key.toLowerCase()];
      if (event.repeat || !pad) return;
      // Without this the space bar would also press whichever button has the focus, and scroll the page.
      event.preventDefault();
      tap(pad, momentOf(event), 'keys');
    });
    const offNotes = notes.subscribe((event) => {
      if (event.source === 'midi')
        tap(event.midi < MIDDLE_C ? 'beat' : 'syllable', event.t, 'midi');
    });
    return () => {
      offKeys();
      offNotes();
      window.clearTimeout(timer.current);
    };
  }, []);

  const words: Record<Pad, [string, string]> = {
    beat: ['The beat', 'F'],
    syllable: ['Syllables', 'J and K'],
  };
  return (
    <div class="flow-pads" data-testid="flow-pads" data-has={has.join(' ')}>
      {has.map((pad) => (
        <button
          type="button"
          key={pad}
          class={`tap-pad${lit === pad ? ' down' : ''}`}
          disabled={waits.includes(pad)}
          onPointerDown={(event) => {
            event.preventDefault();
            tap(pad, momentOf(event), 'pad');
          }}
          data-testid={`pad-${pad}`}
        >
          {words[pad][0]}
          <kbd>{words[pad][1]}</kbd>
        </button>
      ))}
    </div>
  );
}
