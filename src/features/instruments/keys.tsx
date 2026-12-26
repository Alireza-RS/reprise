// Which keys lie on the screen for an instrument: as many as there is room
// for, and all it sounds on within reach.

import type { ComponentChildren, RefObject } from 'preact';
import { useLayoutEffect, useState } from 'preact/hooks';
import { rangeOf, reachOf } from '../../audio/instruments';
import { isNatural, noteName } from '../../engine/music/notes';
import { PIANO_KEYS, type Playable } from './families';
import type { Hands } from './hands';

/** Between which keys it was recorded, and between which it sounds at all. */
export const rangeFor = (name: Playable) => (name === 'piano' ? PIANO_KEYS : rangeOf(name));
export const reachFor = (name: Playable) => (name === 'piano' ? PIANO_KEYS : reachOf(name));

const cAtOrBelow = (midi: number) => midi - (((midi % 12) + 12) % 12);

/** The key that is so many white keys above a white one, counting both. */
function whiteAbove(low: number, count: number): number {
  let midi = low;
  for (let seen = 1; seen < count;) {
    midi += 1;
    if (isNatural(midi)) seen += 1;
  }
  return midi;
}

/** The lowest and the highest C that the keys on the screen may begin at, so that all it sounds on can be reached and no more. */
function limitsOf(name: Playable, whites: number): [number, number] {
  const [from, to] = reachFor(name);
  const lowest = cAtOrBelow(from);
  let highest = lowest;
  while (whiteAbove(highest, whites) < to) highest += 12;
  return [lowest, highest];
}

/** Where the keys on the screen begin when an instrument is chosen: around the middle of what was recorded of it. */
function beginsAt(name: Playable, whites: number): number {
  const [from, to] = rangeFor(name);
  const [lowest, highest] = limitsOf(name, whites);
  const wanted = cAtOrBelow(Math.round((from + to) / 2 - (whites * 12) / 14 + 5));
  return Math.min(highest, Math.max(lowest, wanted));
}

export interface KeysShown {
  from: number;
  to: number;
  /** Moves them by an octave. Nothing where there is no further to go. */
  lower?: () => void;
  higher?: () => void;
}

/** On a phone an octave, on a desk three. For each instrument they are where they were left. */
export function useKeysShown(page: RefObject<HTMLElement | null>, name: Playable): KeysShown {
  const [whites, setWhites] = useState(15);
  useLayoutEffect(() => {
    const box = page.current;
    if (!box) return;
    const fit = () => {
      const em = parseFloat(getComputedStyle(box).fontSize) || 16;
      setWhites(Math.min(22, Math.max(8, Math.floor(box.clientWidth / (2.4 * em)))));
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(fit);
    watch.observe(box);
    return () => watch.disconnect();
  }, []);
  const [lows, setLows] = useState<Partial<Record<Playable, number>>>({});
  const [lowest, highest] = limitsOf(name, whites);
  const from = Math.min(highest, Math.max(lowest, lows[name] ?? beginsAt(name, whites)));
  const moveTo = (low: number) => () => setLows({ ...lows, [name]: low });
  return {
    from,
    to: whiteAbove(from, whites),
    ...(from > lowest ? { lower: moveTo(from - 12) } : {}),
    ...(from < highest ? { higher: moveTo(from + 12) } : {}),
  };
}

/** What stands above the keys: which ones they are, how to move them, and with `hands` how to end all that sounds. */
export function KeysTop(props: { shown: KeysShown; hands?: Hands; children?: ComponentChildren }) {
  const { shown, hands } = props;
  const { from, to, lower, higher } = shown;
  return (
    <div class="row spread keys-top">
      <span data-testid="keys-shown">
        Keys {noteName(from)} to {noteName(to)}
      </span>
      <span class="row">
        {props.children}
        <button
          type="button"
          class="chip"
          disabled={!lower}
          onClick={lower}
          data-testid="keys-lower"
        >
          Lower
        </button>
        <button
          type="button"
          class="chip"
          disabled={!higher}
          onClick={higher}
          data-testid="keys-higher"
        >
          Higher
        </button>
        {hands && (
          <button
            type="button"
            class="chip"
            onClick={() => hands.letAllGo()}
            data-testid="keys-quiet"
          >
            Silence
          </button>
        )}
      </span>
    </div>
  );
}
